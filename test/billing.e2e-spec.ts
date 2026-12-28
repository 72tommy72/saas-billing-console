import { ConflictException, ServiceUnavailableException } from '@nestjs/common';
import { InvoiceStatus, SubscriptionStatus } from '@prisma/client';
import {
  API,
  addUser,
  createPlan,
  createSubscription,
  linkCustomer,
  registerCompany,
  Session,
} from './utils/factories';
import { stripeSubscription } from './utils/stripe-fixtures';
import { createTestApp, resetDatabase, TestContext } from './utils/test-app';

describe('Billing: checkout, portal, subscriptions, invoices, entitlements (e2e)', () => {
  let ctx: TestContext;
  let admin: Session;

  beforeAll(async () => {
    ctx = await createTestApp();
  });
  beforeEach(async () => {
    await resetDatabase(ctx);
    ctx.stripe.reset();
    admin = await registerCompany(ctx, { companyName: 'Acme' });
  });
  afterAll(() => ctx.app.close());

  describe('checkout', () => {
    it('creates the Stripe customer once and a subscription-mode session with server-built URLs', async () => {
      const plan = await createPlan(ctx.prisma, { trialDays: 14 });
      const res = await ctx
        .http()
        .post(`${API}/billing/checkout`)
        .set(admin.auth)
        .send({ planId: plan.id })
        .expect(201);
      expect(res.body.url).toMatch(/^https:\/\/checkout\.stripe\.test/);

      expect(ctx.stripe.createCustomer).toHaveBeenCalledTimes(1);
      const company = await ctx.prisma.company.findUniqueOrThrow({
        where: { id: admin.user.companyId },
      });
      expect(company.stripeCustomerId).toMatch(/^cus_/);

      const params = (ctx.stripe.createCheckoutSession as jest.Mock).mock
        .calls[0][0];
      expect(params).toMatchObject({
        mode: 'subscription',
        customer: company.stripeCustomerId,
        client_reference_id: admin.user.companyId,
        line_items: [{ price: plan.stripePriceId, quantity: 1 }],
        subscription_data: {
          metadata: { companyId: admin.user.companyId, planId: plan.id },
          trial_period_days: 14,
        },
        success_url:
          'http://localhost:5173/billing/success?session_id={CHECKOUT_SESSION_ID}',
        cancel_url: 'http://localhost:5173/billing/cancel',
      });

      // Second checkout reuses the same customer.
      await ctx
        .http()
        .post(`${API}/billing/checkout`)
        .set(admin.auth)
        .send({ planId: plan.id })
        .expect(201);
      expect(ctx.stripe.createCustomer).toHaveBeenCalledTimes(1);
    });

    it('keeps at most one payable checkout session per company, even under concurrency', async () => {
      // Regression for a review finding: two open sessions could both be paid.
      const plan = await createPlan(ctx.prisma);
      const first = await ctx
        .http()
        .post(`${API}/billing/checkout`)
        .set(admin.auth)
        .send({ planId: plan.id })
        .expect(201);

      const results = await Promise.all(
        [1, 2, 3].map(() =>
          ctx
            .http()
            .post(`${API}/billing/checkout`)
            .set(admin.auth)
            .send({ planId: plan.id }),
        ),
      );
      expect(results.map((r) => r.status)).toEqual([201, 201, 201]);

      const company = await ctx.prisma.company.findUniqueOrThrow({
        where: { id: admin.user.companyId },
      });
      const stillOpen =
        ctx.stripe.openSessions.get(company.stripeCustomerId!) ?? [];
      expect(stillOpen).toHaveLength(1); // every earlier session was expired
      expect(stillOpen[0]).not.toBe(first.body.sessionId);
      const audits = await ctx.prisma.auditLog.findMany({
        where: { action: 'billing.checkout_started' },
      });
      const expired = audits.flatMap(
        (a) => (a.metadata as any).expiredSessions,
      );
      expect(expired).toContain(first.body.sessionId);
    });

    it('does not replace checkout after uncertain expiry', async () => {
      const plan = await createPlan(ctx.prisma);
      (
        ctx.stripe.expireOpenCheckoutSessions as jest.Mock
      ).mockRejectedValueOnce(new ServiceUnavailableException());
      await ctx
        .http()
        .post(`${API}/billing/checkout`)
        .set(admin.auth)
        .send({ planId: plan.id })
        .expect(503);
      expect(ctx.stripe.createCheckoutSession).not.toHaveBeenCalled();
    });

    it('does not replace checkout when Stripe is ahead of the local projection', async () => {
      const plan = await createPlan(ctx.prisma);
      (ctx.stripe.checkoutPredecessor as jest.Mock).mockRejectedValueOnce(
        new ConflictException({ code: 'SUBSCRIPTION_ALREADY_ACTIVE' }),
      );
      await ctx
        .http()
        .post(`${API}/billing/checkout`)
        .set(admin.auth)
        .send({ planId: plan.id })
        .expect(409);
      expect(ctx.stripe.createCheckoutSession).not.toHaveBeenCalled();
    });

    it('does not expose checkout status across companies and waits for projection', async () => {
      const plan = await createPlan(ctx.prisma);
      const customer = await linkCustomer(ctx.prisma, admin.user.companyId);
      const other = await registerCompany(ctx);
      await linkCustomer(ctx.prisma, other.user.companyId);
      (ctx.stripe.retrieveCheckoutSession as jest.Mock).mockResolvedValue({
        id: 'cs_demo_123',
        customer,
        status: 'complete',
        mode: 'subscription',
        subscription: 'sub_checkout_pending',
      });
      const owned = await ctx
        .http()
        .get(`${API}/billing/checkout/cs_demo_123`)
        .set(admin.auth)
        .expect(200);
      expect(owned.body).toEqual({
        checkoutStatus: 'complete',
        providerSubscriptionId: 'sub_checkout_pending',
        subscriptionStatus: null,
      });
      await createSubscription(ctx.prisma, {
        companyId: admin.user.companyId,
        planId: plan.id,
        stripeSubscriptionId: 'sub_checkout_pending',
      });
      const projected = await ctx
        .http()
        .get(`${API}/billing/checkout/cs_demo_123`)
        .set(admin.auth)
        .expect(200);
      expect(projected.body.subscriptionStatus).toBe('ACTIVE');
      await ctx
        .http()
        .get(`${API}/billing/checkout/cs_demo_123`)
        .set(other.auth)
        .expect(404);
    });

    it('does not accept client-supplied redirect URLs (no open redirect)', async () => {
      const plan = await createPlan(ctx.prisma);
      await ctx
        .http()
        .post(`${API}/billing/checkout`)
        .set(admin.auth)
        .send({ planId: plan.id, successUrl: 'https://evil.example/steal' })
        .expect(400);
    });

    it('offers the trial only on the first subscription', async () => {
      const plan = await createPlan(ctx.prisma, { trialDays: 14 });
      await createSubscription(ctx.prisma, {
        companyId: admin.user.companyId,
        planId: plan.id,
        status: SubscriptionStatus.CANCELED,
      });
      await ctx
        .http()
        .post(`${API}/billing/checkout`)
        .set(admin.auth)
        .send({ planId: plan.id })
        .expect(201);
      const params = (ctx.stripe.createCheckoutSession as jest.Mock).mock
        .calls[0][0];
      expect(params.subscription_data.trial_period_days).toBeUndefined();
    });

    it('refuses a second subscription while one is active', async () => {
      const plan = await createPlan(ctx.prisma);
      await createSubscription(ctx.prisma, {
        companyId: admin.user.companyId,
        planId: plan.id,
      });
      const res = await ctx
        .http()
        .post(`${API}/billing/checkout`)
        .set(admin.auth)
        .send({ planId: plan.id })
        .expect(409);
      expect(res.body.code).toBe('SUBSCRIPTION_ALREADY_ACTIVE');
      expect(ctx.stripe.createCheckoutSession).not.toHaveBeenCalled();
    });

    it('rejects archived plans and plans without a Stripe price', async () => {
      const archived = await createPlan(ctx.prisma, { isActive: false });
      await ctx
        .http()
        .post(`${API}/billing/checkout`)
        .set(admin.auth)
        .send({ planId: archived.id })
        .expect(404);
      const unpriced = await createPlan(ctx.prisma, {
        stripePriceId: null,
        stripeProductId: null,
      });
      const res = await ctx
        .http()
        .post(`${API}/billing/checkout`)
        .set(admin.auth)
        .send({ planId: unpriced.id })
        .expect(409);
      expect(res.body.code).toBe('PLAN_NOT_PURCHASABLE');
    });

    it('is reserved for company admins', async () => {
      const member = await addUser(ctx, admin);
      const plan = await createPlan(ctx.prisma);
      await ctx
        .http()
        .post(`${API}/billing/checkout`)
        .set(member.auth)
        .send({ planId: plan.id })
        .expect(403);
    });
  });

  describe('customer portal', () => {
    it('requires an existing billing account', async () => {
      const res = await ctx
        .http()
        .post(`${API}/billing/portal`)
        .set(admin.auth)
        .expect(409);
      expect(res.body.code).toBe('NO_BILLING_ACCOUNT');
    });

    it('returns a portal URL with a server-built return URL', async () => {
      const customer = await linkCustomer(ctx.prisma, admin.user.companyId);
      const res = await ctx
        .http()
        .post(`${API}/billing/portal`)
        .set(admin.auth)
        .expect(201);
      expect(res.body.url).toMatch(/^https:\/\/billing\.stripe\.test/);
      expect(ctx.stripe.createPortalSession).toHaveBeenCalledWith(
        customer,
        'http://localhost:5173/billing',
      );
    });
  });

  describe('subscription management', () => {
    async function activeSubscription() {
      const plan = await createPlan(ctx.prisma, { name: 'Pro' });
      const customer = await linkCustomer(ctx.prisma, admin.user.companyId);
      const sub = await createSubscription(ctx.prisma, {
        companyId: admin.user.companyId,
        planId: plan.id,
        stripeCustomerId: customer,
        stripePriceId: plan.stripePriceId,
      });
      return { plan, customer, sub };
    }

    it('GET current returns the live subscription with its plan (any member)', async () => {
      const { plan } = await activeSubscription();
      const member = await addUser(ctx, admin);
      const res = await ctx
        .http()
        .get(`${API}/subscriptions/current`)
        .set(member.auth)
        .expect(200);
      expect(res.body).toMatchObject({
        status: 'ACTIVE',
        plan: { id: plan.id, name: 'Pro' },
      });
    });

    it('cancels at period end through Stripe and reflects it immediately', async () => {
      const { plan, customer, sub } = await activeSubscription();
      (ctx.stripe.updateSubscription as jest.Mock).mockResolvedValue(
        stripeSubscription({
          id: sub.stripeSubscriptionId,
          customer,
          priceId: plan.stripePriceId!,
          productId: plan.stripeProductId!,
          cancelAtPeriodEnd: true,
        }),
      );
      const res = await ctx
        .http()
        .post(`${API}/subscriptions/current/cancel`)
        .set(admin.auth)
        .send({})
        .expect(200);
      expect(ctx.stripe.updateSubscription).toHaveBeenCalledWith(
        sub.stripeSubscriptionId,
        { cancel_at_period_end: true },
      );
      expect(res.body.cancelAtPeriodEnd).toBe(true);
      expect(res.body.status).toBe('ACTIVE');

      const audit = await ctx.prisma.auditLog.findFirst({
        where: { entityId: sub.id, actorType: 'USER' },
      });
      expect(audit?.actorUserId).toBe(admin.user.id);
    });

    it('resume only works on a subscription scheduled for cancellation', async () => {
      const { plan, customer, sub } = await activeSubscription();
      const notCanceling = await ctx
        .http()
        .post(`${API}/subscriptions/current/resume`)
        .set(admin.auth)
        .expect(409);
      expect(notCanceling.body.code).toBe('SUBSCRIPTION_NOT_CANCELING');

      await ctx.prisma.subscription.update({
        where: { id: sub.id },
        data: { cancelAtPeriodEnd: true },
      });
      (ctx.stripe.updateSubscription as jest.Mock).mockResolvedValue(
        stripeSubscription({
          id: sub.stripeSubscriptionId,
          customer,
          priceId: plan.stripePriceId!,
          productId: plan.stripeProductId!,
        }),
      );
      const res = await ctx
        .http()
        .post(`${API}/subscriptions/current/resume`)
        .set(admin.auth)
        .expect(200);
      expect(res.body.cancelAtPeriodEnd).toBe(false);
    });

    it('changes plan with proration and records the new plan', async () => {
      const { plan, customer, sub } = await activeSubscription();
      const business = await createPlan(ctx.prisma, {
        name: 'Business',
        unitAmount: 9900,
      });
      (ctx.stripe.retrieveSubscription as jest.Mock).mockResolvedValue(
        stripeSubscription({
          id: sub.stripeSubscriptionId,
          customer,
          priceId: plan.stripePriceId!,
          productId: plan.stripeProductId!,
          itemId: 'si_1',
        }),
      );
      (ctx.stripe.updateSubscription as jest.Mock).mockResolvedValue(
        stripeSubscription({
          id: sub.stripeSubscriptionId,
          customer,
          priceId: business.stripePriceId!,
          productId: business.stripeProductId!,
          unitAmount: 9900,
        }),
      );
      const res = await ctx
        .http()
        .post(`${API}/subscriptions/current/change-plan`)
        .set(admin.auth)
        .send({ planId: business.id })
        .expect(200);
      expect(ctx.stripe.updateSubscription).toHaveBeenCalledWith(
        sub.stripeSubscriptionId,
        expect.objectContaining({
          items: [{ id: 'si_1', price: business.stripePriceId }],
          proration_behavior: 'create_prorations',
        }),
      );
      expect(res.body.plan.id).toBe(business.id);
      expect(res.body.unitAmount).toBe(9900);

      const again = await ctx
        .http()
        .post(`${API}/subscriptions/current/change-plan`)
        .set(admin.auth)
        .send({ planId: business.id })
        .expect(409);
      expect(again.body.code).toBe('ALREADY_ON_PLAN');
    });

    it('returns 404 NO_ACTIVE_SUBSCRIPTION when there is nothing to manage', async () => {
      const res = await ctx
        .http()
        .post(`${API}/subscriptions/current/cancel`)
        .set(admin.auth)
        .send({})
        .expect(404);
      expect(res.body.code).toBe('NO_ACTIVE_SUBSCRIPTION');
    });

    it('maps Stripe failures to a 5xx gateway error without partial local changes', async () => {
      const { sub } = await activeSubscription();
      const { BadGatewayException } = await import('@nestjs/common');
      (ctx.stripe.updateSubscription as jest.Mock).mockRejectedValue(
        new BadGatewayException({
          code: 'PAYMENT_PROVIDER_ERROR',
          message: 'Payment provider request failed',
        }),
      );
      const res = await ctx
        .http()
        .post(`${API}/subscriptions/current/cancel`)
        .set(admin.auth)
        .send({})
        .expect(502);
      expect(res.body.code).toBe('PAYMENT_PROVIDER_ERROR');
      const unchanged = await ctx.prisma.subscription.findUniqueOrThrow({
        where: { id: sub.id },
      });
      expect(unchanged.cancelAtPeriodEnd).toBe(false);
    });
  });

  describe('invoices', () => {
    it('lists and shows invoices with line items, filtered by status', async () => {
      const invoice = await ctx.prisma.invoice.create({
        data: {
          companyId: admin.user.companyId,
          stripeInvoiceId: 'in_1',
          number: 'ACME-0001',
          status: InvoiceStatus.PAID,
          currency: 'usd',
          subtotal: 2900,
          total: 2900,
          amountDue: 2900,
          amountPaid: 2900,
          amountRemaining: 0,
          lines: {
            create: [
              {
                stripeLineItemId: 'il_1',
                amount: 2900,
                currency: 'usd',
                description: 'Pro plan',
              },
            ],
          },
        },
      });
      await ctx.prisma.invoice.create({
        data: {
          companyId: admin.user.companyId,
          stripeInvoiceId: 'in_2',
          status: InvoiceStatus.OPEN,
          currency: 'usd',
          subtotal: 2900,
          total: 2900,
          amountDue: 2900,
          amountPaid: 0,
          amountRemaining: 2900,
        },
      });
      const all = await ctx
        .http()
        .get(`${API}/billing/invoices`)
        .set(admin.auth)
        .expect(200);
      expect(all.body.data).toHaveLength(2);
      const open = await ctx
        .http()
        .get(`${API}/billing/invoices?status=open`)
        .set(admin.auth)
        .expect(200);
      expect(open.body.data.map((i: any) => i.status)).toEqual(['OPEN']);

      const one = await ctx
        .http()
        .get(`${API}/billing/invoices/${invoice.id}`)
        .set(admin.auth)
        .expect(200);
      expect(one.body).toMatchObject({
        number: 'ACME-0001',
        lines: [{ description: 'Pro plan', amount: 2900 }],
      });
    });
  });

  describe('entitlements', () => {
    it('reports no features without an entitled subscription', async () => {
      const res = await ctx
        .http()
        .get(`${API}/entitlements`)
        .set(admin.auth)
        .expect(200);
      expect(res.body).toMatchObject({
        hasActiveSubscription: false,
        features: {},
        limits: { maxUsers: null },
        usage: { users: 1 },
      });
    });

    it('exposes plan features while ACTIVE / PAST_DUE and removes them when UNPAID', async () => {
      const plan = await createPlan(ctx.prisma, {
        features: { maxUsers: 10, auditLog: true },
      });
      const sub = await createSubscription(ctx.prisma, {
        companyId: admin.user.companyId,
        planId: plan.id,
      });
      let res = await ctx
        .http()
        .get(`${API}/entitlements`)
        .set(admin.auth)
        .expect(200);
      expect(res.body).toMatchObject({
        hasActiveSubscription: true,
        features: { auditLog: true },
        limits: { maxUsers: 10 },
      });

      await ctx.prisma.subscription.update({
        where: { id: sub.id },
        data: { status: SubscriptionStatus.PAST_DUE },
      });
      res = await ctx
        .http()
        .get(`${API}/entitlements`)
        .set(admin.auth)
        .expect(200);
      expect(res.body.hasActiveSubscription).toBe(true);

      await ctx.prisma.subscription.update({
        where: { id: sub.id },
        data: { status: SubscriptionStatus.UNPAID },
      });
      res = await ctx
        .http()
        .get(`${API}/entitlements`)
        .set(admin.auth)
        .expect(200);
      expect(res.body.hasActiveSubscription).toBe(false);
    });

    it('gates the company audit log behind the plan feature "auditLog"', async () => {
      const blocked = await ctx
        .http()
        .get(`${API}/audit-logs`)
        .set(admin.auth)
        .expect(403);
      expect(blocked.body.code).toBe('FEATURE_NOT_AVAILABLE');

      const plan = await createPlan(ctx.prisma, {
        features: { auditLog: true },
      });
      await createSubscription(ctx.prisma, {
        companyId: admin.user.companyId,
        planId: plan.id,
      });
      const res = await ctx
        .http()
        .get(`${API}/audit-logs`)
        .set(admin.auth)
        .expect(200);
      expect(res.body.data.map((e: any) => e.action)).toContain(
        'company.registered',
      );
      expect(
        res.body.data.every((e: any) => e.companyId === admin.user.companyId),
      ).toBe(true);
    });
  });
});

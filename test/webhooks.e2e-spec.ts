import {
  InvoiceStatus,
  PaymentStatus,
  SubscriptionStatus,
  WebhookEventStatus,
} from '@prisma/client';
import type Stripe from 'stripe';
import { signedWebhook } from './utils/fake-stripe';
import {
  API,
  createPlan,
  createSuperAdmin,
  linkCustomer,
  registerCompany,
  Session,
} from './utils/factories';
import {
  charge,
  checkoutSession,
  invoicePayment,
  paymentIntent,
  stripeEvent,
  stripeInvoice,
  stripeSubscription,
} from './utils/stripe-fixtures';
import { createTestApp, resetDatabase, TestContext } from './utils/test-app';

const WEBHOOK = `${API}/webhooks/stripe`;

describe('Stripe webhooks (e2e)', () => {
  let ctx: TestContext;
  let admin: Session;
  let customer: string;
  let plan: Awaited<ReturnType<typeof createPlan>>;
  /** What "Stripe" currently holds; subscription events are applied from here. */
  let stripeSubs: Map<string, Stripe.Subscription>;

  beforeAll(async () => {
    ctx = await createTestApp();
  });
  beforeEach(async () => {
    await resetDatabase(ctx);
    ctx.stripe.reset();
    stripeSubs = new Map();
    (ctx.stripe.retrieveSubscription as jest.Mock).mockImplementation(
      async (id: string) => {
        const sub = stripeSubs.get(id);
        if (!sub) throw new Error(`No such subscription: ${id}`);
        return sub;
      },
    );
    admin = await registerCompany(ctx, { companyName: 'Acme' });
    customer = await linkCustomer(ctx.prisma, admin.user.companyId);
    plan = await createPlan(ctx.prisma, {
      name: 'Pro',
      features: { maxUsers: 10 },
    });
  });
  afterAll(() => ctx.app.close());

  /**
   * Delivers a signed event. For subscription events the object also becomes Stripe's
   * current state, unless `updateStripe: false` (to simulate a late/old delivery).
   */
  const send = (
    event: Stripe.Event,
    options: { updateStripe?: boolean } = {},
  ) => {
    if (
      event.type.startsWith('customer.subscription.') &&
      options.updateStripe !== false
    ) {
      const sub = event.data.object as Stripe.Subscription;
      stripeSubs.set(sub.id, sub);
    }
    const { payload, signature } = signedWebhook(event);
    return ctx
      .http()
      .post(WEBHOOK)
      .set('Content-Type', 'application/json')
      .set('Stripe-Signature', signature)
      .send(payload);
  };

  const subFor = (
    overrides: Partial<Parameters<typeof stripeSubscription>[0]> = {},
  ) =>
    stripeSubscription({
      customer,
      priceId: plan.stripePriceId!,
      productId: plan.stripeProductId!,
      ...overrides,
    });

  describe('signature verification', () => {
    it('rejects a missing signature', async () => {
      const res = await ctx
        .http()
        .post(WEBHOOK)
        .set('Content-Type', 'application/json')
        .send('{}')
        .expect(400);
      expect(res.body.code).toBe('WEBHOOK_SIGNATURE_MISSING');
    });

    it('rejects an invalid signature and a tampered body', async () => {
      const event = stripeEvent('customer.subscription.created', subFor());
      const { payload, signature } = signedWebhook(event);
      await ctx
        .http()
        .post(WEBHOOK)
        .set('Content-Type', 'application/json')
        .set('Stripe-Signature', 't=1,v1=deadbeef')
        .send(payload)
        .expect(400);
      const tampered = payload.replace('"active"', '"canceled"');
      const res = await ctx
        .http()
        .post(WEBHOOK)
        .set('Content-Type', 'application/json')
        .set('Stripe-Signature', signature)
        .send(tampered)
        .expect(400);
      expect(res.body.code).toBe('WEBHOOK_SIGNATURE_INVALID');
      expect(await ctx.prisma.webhookEvent.count()).toBe(0);
    });

    it('accepts a correctly signed event and stores it', async () => {
      const event = stripeEvent('customer.subscription.created', subFor());
      const res = await send(event).expect(200);
      expect(res.body).toEqual({ received: true });
      const stored = await ctx.prisma.webhookEvent.findUniqueOrThrow({
        where: { stripeEventId: event.id },
      });
      expect(stored.status).toBe(WebhookEventStatus.PROCESSED);
      expect(stored.type).toBe('customer.subscription.created');
    });
  });

  describe('idempotency', () => {
    it('applies a redelivered event once', async () => {
      const event = stripeEvent('customer.subscription.created', subFor());
      await send(event).expect(200);
      const again = await send(event).expect(200);
      expect(again.body).toEqual({ received: true, duplicate: true });
      expect(await ctx.prisma.subscription.count()).toBe(1);
      expect(
        await ctx.prisma.auditLog.count({
          where: { action: 'subscription.created' },
        }),
      ).toBe(1);
    });

    it('handles concurrent deliveries of the same event exactly once, never acking in-flight ones', async () => {
      const event = stripeEvent('customer.subscription.created', subFor());
      const results = await Promise.all(
        Array.from({ length: 6 }, () => send(event)),
      );
      // Each delivery either processed it, saw it done (200 duplicate), or saw it
      // in progress (409, so Stripe retries). Exactly one processed it.
      expect(results.every((r) => r.status === 200 || r.status === 409)).toBe(
        true,
      );
      expect(
        results.filter((r) => r.status === 200 && !r.body.duplicate),
      ).toHaveLength(1);
      const inFlight = results.filter((r) => r.status === 409);
      inFlight.forEach((r) =>
        expect(r.body.code).toBe('WEBHOOK_EVENT_IN_PROGRESS'),
      );
      expect(await ctx.prisma.webhookEvent.count()).toBe(1);
      expect(await ctx.prisma.subscription.count()).toBe(1);
    });
  });

  describe('subscriptions', () => {
    it('creates the local subscription mapped to company and plan, with basil period fields', async () => {
      const sub = subFor({
        periodStart: new Date('2026-09-01T00:00:00Z'),
        periodEnd: new Date('2026-10-01T00:00:00Z'),
      });
      await send(stripeEvent('customer.subscription.created', sub)).expect(200);
      const local = await ctx.prisma.subscription.findUniqueOrThrow({
        where: { stripeSubscriptionId: sub.id },
      });
      expect(local).toMatchObject({
        companyId: admin.user.companyId,
        planId: plan.id,
        status: SubscriptionStatus.ACTIVE,
        unitAmount: 2900,
        currency: 'usd',
        interval: 'MONTH',
      });
      expect(local.currentPeriodEnd?.toISOString()).toBe(
        '2026-10-01T00:00:00.000Z',
      );
      expect(ctx.stripe.retrieveSubscription).toHaveBeenCalledWith(sub.id);

      const ent = await ctx
        .http()
        .get(`${API}/entitlements`)
        .set(admin.auth)
        .expect(200);
      expect(ent.body).toMatchObject({
        hasActiveSubscription: true,
        limits: { maxUsers: 10 },
      });
    });

    it('still maps the plan after re-pricing (by product, not price)', async () => {
      const sub = subFor({ priceId: 'price_old_retired' });
      await send(stripeEvent('customer.subscription.created', sub)).expect(200);
      const local = await ctx.prisma.subscription.findUniqueOrThrow({
        where: { stripeSubscriptionId: sub.id },
      });
      expect(local.planId).toBe(plan.id);
      expect(local.stripePriceId).toBe('price_old_retired');
    });

    it('applies Stripe’s current state regardless of delivery order', async () => {
      const sub = subFor();
      const newer = stripeEvent(
        'customer.subscription.updated',
        { ...sub, status: 'past_due' },
        { created: new Date('2026-09-10T10:00:00Z') },
      );
      const older = stripeEvent('customer.subscription.created', sub, {
        created: new Date('2026-09-10T09:00:00Z'),
      });

      await send(newer).expect(200); // Stripe now holds past_due
      await send(older, { updateStripe: false }).expect(200); // late delivery

      const local = await ctx.prisma.subscription.findUniqueOrThrow({
        where: { stripeSubscriptionId: sub.id },
      });
      expect(local.status).toBe(SubscriptionStatus.PAST_DUE);
      expect(local.lastEventAt?.toISOString()).toBe('2026-09-10T10:00:00.000Z');
    });

    it('same-second events (created=incomplete, updated=active) cannot regress a paying customer', async () => {
      // Regression for a review finding: ties on `created` used to apply in delivery order.
      const sub = subFor({ status: 'incomplete' });
      const second = new Date('2026-09-10T10:00:00Z');
      const updated = stripeEvent(
        'customer.subscription.updated',
        { ...sub, status: 'active' },
        { created: second },
      );
      const created = stripeEvent('customer.subscription.created', sub, {
        created: second,
      });
      await send(updated).expect(200); // Stripe: active
      await send(created, { updateStripe: false }).expect(200);
      const local = await ctx.prisma.subscription.findUniqueOrThrow({
        where: { stripeSubscriptionId: sub.id },
      });
      expect(local.status).toBe(SubscriptionStatus.ACTIVE);
    });

    it('concurrent different events for one subscription converge to Stripe’s state', async () => {
      // Regression for a review finding: parallel deliveries raced on the row.
      const sub = subFor();
      stripeSubs.set(sub.id, { ...sub, cancel_at_period_end: true });
      const events = [
        stripeEvent('customer.subscription.created', sub),
        stripeEvent('customer.subscription.updated', sub),
        stripeEvent('customer.subscription.updated', sub),
      ];
      const results = await Promise.all(
        events.map((e) => send(e, { updateStripe: false })),
      );
      expect(results.map((r) => r.status)).toEqual([200, 200, 200]);
      const rows = await ctx.prisma.subscription.findMany();
      expect(rows).toHaveLength(1);
      expect(rows[0].cancelAtPeriodEnd).toBe(true);
    });

    it('serializes the provider read as well as the write when snapshots differ', async () => {
      const sub = subFor({ status: 'incomplete' });
      const active = { ...sub, status: 'active' };
      let entered!: () => void;
      let release!: () => void;
      const firstRead = new Promise<void>((resolve) => {
        entered = resolve;
      });
      const oldSnapshot = new Promise<Stripe.Subscription>((resolve) => {
        release = () => resolve(sub);
      });
      (ctx.stripe.retrieveSubscription as jest.Mock)
        .mockImplementationOnce(() => {
          entered();
          return oldSnapshot;
        })
        .mockResolvedValue(active);
      const first = send(stripeEvent('customer.subscription.created', sub), {
        updateStripe: false,
      }).then((reply) => reply.status);
      await firstRead;
      const second = send(stripeEvent('customer.subscription.updated', sub), {
        updateStripe: false,
      }).then((reply) => reply.status);
      try {
        // Wait for the second request to claim its event while the first read is paused.
        const deadline = Date.now() + 3000;
        while (
          (await ctx.prisma.webhookEvent.count()) < 2 &&
          Date.now() < deadline
        ) {
          await new Promise((resolve) => setTimeout(resolve, 10));
        }
        expect(await ctx.prisma.webhookEvent.count()).toBe(2);
        expect(ctx.stripe.retrieveSubscription).toHaveBeenCalledTimes(1);
      } finally {
        release();
      }
      expect(await Promise.all([first, second])).toEqual([200, 200]);
      expect(
        (
          await ctx.prisma.subscription.findUniqueOrThrow({
            where: { stripeSubscriptionId: sub.id },
          })
        ).status,
      ).toBe(SubscriptionStatus.ACTIVE);
    });

    it('customer.subscription.deleted cancels the subscription and removes entitlements', async () => {
      const sub = subFor();
      await send(stripeEvent('customer.subscription.created', sub)).expect(200);
      await send(
        stripeEvent('customer.subscription.deleted', {
          ...sub,
          status: 'canceled',
          ended_at: Math.floor(Date.now() / 1000),
        }),
      ).expect(200);
      const local = await ctx.prisma.subscription.findUniqueOrThrow({
        where: { stripeSubscriptionId: sub.id },
      });
      expect(local.status).toBe(SubscriptionStatus.CANCELED);
      expect(local.endedAt).not.toBeNull();
      const ent = await ctx
        .http()
        .get(`${API}/entitlements`)
        .set(admin.auth)
        .expect(200);
      expect(ent.body.hasActiveSubscription).toBe(false);
      const audit = await ctx.prisma.auditLog.findFirst({
        where: { action: 'subscription.status_changed' },
      });
      expect(audit?.metadata).toMatchObject({
        previousStatus: 'ACTIVE',
        status: 'CANCELED',
      });
    });

    it('flags a company that ends up with two live subscriptions', async () => {
      const root = await createSuperAdmin(ctx);
      await send(stripeEvent('customer.subscription.created', subFor())).expect(
        200,
      );
      await send(stripeEvent('customer.subscription.created', subFor())).expect(
        200,
      );

      const flagged = await ctx.prisma.auditLog.findFirst({
        where: { action: 'billing.duplicate_subscription_detected' },
      });
      expect(flagged?.companyId).toBe(admin.user.companyId);
      const metrics = await ctx
        .http()
        .get(`${API}/admin/metrics`)
        .set(root.auth)
        .expect(200);
      expect(metrics.body.companiesWithDuplicateSubscriptions).toEqual([
        admin.user.companyId,
      ]);
    });

    it('checkout.session.completed links the customer and syncs the subscription from Stripe', async () => {
      await ctx.prisma.company.update({
        where: { id: admin.user.companyId },
        data: { stripeCustomerId: null },
      });
      const sub = subFor({ customer: 'cus_from_checkout' });
      stripeSubs.set(sub.id, sub);

      const session = checkoutSession({
        customer: 'cus_from_checkout',
        subscription: sub.id,
        companyId: admin.user.companyId,
      });
      await send(stripeEvent('checkout.session.completed', session)).expect(
        200,
      );

      expect(ctx.stripe.retrieveSubscription).toHaveBeenCalledWith(sub.id);
      const company = await ctx.prisma.company.findUniqueOrThrow({
        where: { id: admin.user.companyId },
      });
      expect(company.stripeCustomerId).toBe('cus_from_checkout');
      expect(
        await ctx.prisma.subscription.count({
          where: { companyId: admin.user.companyId },
        }),
      ).toBe(1);
    });

    it('ignores one-off (payment mode) checkouts', async () => {
      const session = checkoutSession({
        customer,
        subscription: null,
        companyId: admin.user.companyId,
        mode: 'payment',
      });
      const event = stripeEvent('checkout.session.completed', session);
      await send(event).expect(200);
      const stored = await ctx.prisma.webhookEvent.findUniqueOrThrow({
        where: { stripeEventId: event.id },
      });
      expect(stored.status).toBe(WebhookEventStatus.IGNORED);
    });
  });

  describe('invoices and payments', () => {
    it('invoice.paid stores the invoice, its lines, and links it to the subscription', async () => {
      const sub = subFor();
      const invoice = stripeInvoice({
        customer,
        subscription: sub.id,
        total: 2900,
        number: 'ACME-0001',
        lines: [
          { amount: 2500, description: 'Pro' },
          { amount: 400, description: 'Tax' },
        ],
      });
      // Invoice arrives BEFORE its subscription...
      await send(stripeEvent('invoice.paid', invoice)).expect(200);
      let local = await ctx.prisma.invoice.findUniqueOrThrow({
        where: { stripeInvoiceId: invoice.id! },
        include: { lines: true },
      });
      expect(local).toMatchObject({
        status: InvoiceStatus.PAID,
        total: 2900,
        amountPaid: 2900,
        number: 'ACME-0001',
        subscriptionId: null,
      });
      expect(local.lines.map((l) => l.amount).sort((x, y) => x - y)).toEqual([
        400, 2500,
      ]);

      // ...and is linked once the subscription is synced.
      await send(stripeEvent('customer.subscription.created', sub)).expect(200);
      local = await ctx.prisma.invoice.findUniqueOrThrow({
        where: { stripeInvoiceId: invoice.id! },
        include: { lines: true },
      });
      expect(local.subscriptionId).not.toBeNull();
    });

    it('never moves an invoice backwards (paid then same-second finalized)', async () => {
      // Regression for a review finding: a same-second `finalized` re-opened a paid invoice.
      const second = new Date('2026-09-10T10:00:00Z');
      const paid = stripeInvoice({ customer, status: 'paid', total: 2900 });
      const finalized = {
        ...paid,
        status: 'open',
        amount_paid: 0,
        amount_remaining: 2900,
      };
      await send(stripeEvent('invoice.paid', paid, { created: second })).expect(
        200,
      );
      const event = stripeEvent('invoice.finalized', finalized, {
        created: second,
      });
      await send(event).expect(200);

      const local = await ctx.prisma.invoice.findUniqueOrThrow({
        where: { stripeInvoiceId: paid.id! },
      });
      expect(local).toMatchObject({
        status: InvoiceStatus.PAID,
        amountPaid: 2900,
      });
      const stored = await ctx.prisma.webhookEvent.findUniqueOrThrow({
        where: { stripeEventId: event.id },
      });
      expect(stored.notes).toBe('stale event skipped');
    });

    it('fetches all line items when Stripe paginates them', async () => {
      const invoice = stripeInvoice({ customer, hasMoreLines: true });
      const allLines = Array.from({ length: 12 }, (_, i) => ({
        ...(invoice.lines.data[0] as any),
        id: `il_page_${i}`,
        amount: 100,
      }));
      (ctx.stripe.listInvoiceLineItems as jest.Mock).mockResolvedValue(
        allLines,
      );
      await send(stripeEvent('invoice.finalized', invoice)).expect(200);
      expect(await ctx.prisma.invoiceLineItem.count()).toBe(12);
    });

    it('invoice_payment.paid records exactly one SUCCEEDED payment linked to the invoice', async () => {
      const invoice = stripeInvoice({ customer, total: 2900 });
      await send(stripeEvent('invoice.paid', invoice)).expect(200);
      const ip = invoicePayment({
        invoice: invoice.id!,
        paymentIntent: 'pi_111',
        amountPaid: 2900,
        charge: 'ch_111',
      });
      await send(stripeEvent('invoice_payment.paid', ip)).expect(200);
      await send(stripeEvent('invoice_payment.paid', ip)).expect(200); // same payment, new event id

      const payments = await ctx.prisma.payment.findMany();
      expect(payments).toHaveLength(1);
      expect(payments[0]).toMatchObject({
        stripePaymentId: 'pi_111',
        stripeChargeId: 'ch_111',
        status: PaymentStatus.SUCCEEDED,
        amount: 2900,
        companyId: admin.user.companyId,
      });
      const localInvoice = await ctx.prisma.invoice.findUniqueOrThrow({
        where: { stripeInvoiceId: invoice.id! },
      });
      expect(payments[0].invoiceId).toBe(localInvoice.id);
    });

    it('fetches the invoice when the payment event arrives first', async () => {
      const invoice = stripeInvoice({ customer, total: 1500 });
      (ctx.stripe.retrieveInvoice as jest.Mock).mockResolvedValue(invoice);
      await send(
        stripeEvent(
          'invoice_payment.paid',
          invoicePayment({
            invoice: invoice.id!,
            paymentIntent: 'pi_222',
            amountPaid: 1500,
          }),
        ),
      ).expect(200);
      expect(ctx.stripe.retrieveInvoice).toHaveBeenCalledWith(invoice.id);
      expect(await ctx.prisma.invoice.count()).toBe(1);
      expect(
        await ctx.prisma.payment.count({
          where: { status: PaymentStatus.SUCCEEDED },
        }),
      ).toBe(1);
    });

    it('a failed attempt followed by a successful retry ends as one SUCCEEDED payment', async () => {
      const invoice = stripeInvoice({ customer, total: 2900 });
      await send(stripeEvent('invoice.paid', invoice)).expect(200);

      await send(
        stripeEvent(
          'payment_intent.payment_failed',
          paymentIntent({ id: 'pi_retry', customer, amount: 2900 }),
          { created: new Date(Date.now() - 120_000) },
        ),
      ).expect(200);
      let payment = await ctx.prisma.payment.findUniqueOrThrow({
        where: { stripePaymentId: 'pi_retry' },
      });
      expect(payment.status).toBe(PaymentStatus.FAILED);
      expect(payment.failureMessage).toBe('Your card was declined.');

      await send(
        stripeEvent(
          'invoice_payment.paid',
          invoicePayment({
            invoice: invoice.id!,
            paymentIntent: 'pi_retry',
            amountPaid: 2900,
          }),
          { created: new Date(Date.now() - 60_000) },
        ),
      ).expect(200);
      payment = await ctx.prisma.payment.findUniqueOrThrow({
        where: { stripePaymentId: 'pi_retry' },
      });
      expect(payment.status).toBe(PaymentStatus.SUCCEEDED);
      expect(payment.failureMessage).toBeNull();

      // A late failure event must never downgrade a success.
      await send(
        stripeEvent(
          'payment_intent.payment_failed',
          paymentIntent({ id: 'pi_retry', customer, amount: 2900 }),
        ),
      ).expect(200);
      payment = await ctx.prisma.payment.findUniqueOrThrow({
        where: { stripePaymentId: 'pi_retry' },
      });
      expect(payment.status).toBe(PaymentStatus.SUCCEEDED);
      expect(await ctx.prisma.payment.count()).toBe(1);
    });

    it('charge.refunded marks partial then full refunds, and refunds never decrease', async () => {
      const invoice = stripeInvoice({ customer, total: 2900 });
      await send(stripeEvent('invoice.paid', invoice)).expect(200);
      await send(
        stripeEvent(
          'invoice_payment.paid',
          invoicePayment({
            invoice: invoice.id!,
            paymentIntent: 'pi_ref',
            amountPaid: 2900,
          }),
          { created: new Date(Date.now() - 180_000) },
        ),
      ).expect(200);

      await send(
        stripeEvent(
          'charge.refunded',
          charge({
            paymentIntent: 'pi_ref',
            amount: 2900,
            amountRefunded: 1000,
            customer,
          }),
          { created: new Date(Date.now() - 120_000) },
        ),
      ).expect(200);
      let payment = await ctx.prisma.payment.findUniqueOrThrow({
        where: { stripePaymentId: 'pi_ref' },
      });
      expect(payment).toMatchObject({
        status: PaymentStatus.PARTIALLY_REFUNDED,
        amountRefunded: 1000,
      });

      await send(
        stripeEvent(
          'charge.refunded',
          charge({
            paymentIntent: 'pi_ref',
            amount: 2900,
            amountRefunded: 2900,
            customer,
          }),
          { created: new Date(Date.now() - 60_000) },
        ),
      ).expect(200);
      // A snapshot showing a smaller refund can never reduce the recorded amount.
      await send(
        stripeEvent(
          'charge.refunded',
          charge({
            paymentIntent: 'pi_ref',
            amount: 2900,
            amountRefunded: 1000,
            customer,
          }),
        ),
      ).expect(200);
      payment = await ctx.prisma.payment.findUniqueOrThrow({
        where: { stripePaymentId: 'pi_ref' },
      });
      expect(payment).toMatchObject({
        status: PaymentStatus.REFUNDED,
        amountRefunded: 2900,
      });
    });

    it('a refund that arrives before its payment is retried, not lost', async () => {
      // Regression for a review finding: this used to be acknowledged and dropped.
      const refund = stripeEvent(
        'charge.refunded',
        charge({
          paymentIntent: 'pi_early',
          amount: 2900,
          amountRefunded: 500,
          customer,
        }),
      );
      const first = await send(refund).expect(500);
      expect(first.body.code).toBe('WEBHOOK_PROCESSING_FAILED');

      const invoice = stripeInvoice({ customer, total: 2900 });
      await send(stripeEvent('invoice.paid', invoice)).expect(200);
      await send(
        stripeEvent(
          'invoice_payment.paid',
          invoicePayment({
            invoice: invoice.id!,
            paymentIntent: 'pi_early',
            amountPaid: 2900,
          }),
          { created: new Date(Date.now() - 60_000) },
        ),
      ).expect(200);

      await send(refund).expect(200); // Stripe's retry
      const payment = await ctx.prisma.payment.findUniqueOrThrow({
        where: { stripePaymentId: 'pi_early' },
      });
      expect(payment).toMatchObject({
        status: PaymentStatus.PARTIALLY_REFUNDED,
        amountRefunded: 500,
      });
    });

    it('ignores failed payment intents and refunds of unknown customers', async () => {
      const event = stripeEvent(
        'payment_intent.payment_failed',
        paymentIntent({ customer: 'cus_not_ours', amount: 500 }),
      );
      await send(event).expect(200);
      const stored = await ctx.prisma.webhookEvent.findUniqueOrThrow({
        where: { stripeEventId: event.id },
      });
      expect(stored.status).toBe(WebhookEventStatus.IGNORED);

      const refund = stripeEvent(
        'charge.refunded',
        charge({
          paymentIntent: 'pi_other',
          amount: 100,
          amountRefunded: 100,
          customer: 'cus_not_ours',
        }),
      );
      await send(refund).expect(200);
      expect(await ctx.prisma.payment.count()).toBe(0);
    });
  });

  describe('failures and retries', () => {
    it('answers 500 for an unmappable subscription so Stripe retries, then succeeds once fixed', async () => {
      const sub = subFor({ customer: 'cus_unknown' });
      const event = stripeEvent('customer.subscription.created', sub);
      const res = await send(event).expect(500);
      expect(res.body.code).toBe('WEBHOOK_PROCESSING_FAILED');
      let stored = await ctx.prisma.webhookEvent.findUniqueOrThrow({
        where: { stripeEventId: event.id },
      });
      expect(stored.status).toBe(WebhookEventStatus.FAILED);
      expect(stored.lastError).toContain('cus_unknown');
      expect(await ctx.prisma.subscription.count()).toBe(0); // nothing half-written

      await ctx.prisma.company.update({
        where: { id: admin.user.companyId },
        data: { stripeCustomerId: 'cus_unknown' },
      });
      await send(event).expect(200); // Stripe's automatic retry
      stored = await ctx.prisma.webhookEvent.findUniqueOrThrow({
        where: { stripeEventId: event.id },
      });
      expect(stored).toMatchObject({
        status: WebhookEventStatus.PROCESSED,
        attempts: 2,
        lastError: null,
      });
      expect(await ctx.prisma.subscription.count()).toBe(1);
    });

    it('SUPER_ADMIN can retry a FAILED event from its stored payload', async () => {
      const root = await createSuperAdmin(ctx);
      const sub = subFor({ customer: 'cus_later' });
      const event = stripeEvent('customer.subscription.created', sub);
      await send(event).expect(500);
      const stored = await ctx.prisma.webhookEvent.findUniqueOrThrow({
        where: { stripeEventId: event.id },
      });

      const failedList = await ctx
        .http()
        .get(`${API}/admin/webhook-events?status=failed`)
        .set(root.auth)
        .expect(200);
      expect(failedList.body.data.map((e: any) => e.id)).toEqual([stored.id]);

      await ctx.prisma.company.update({
        where: { id: admin.user.companyId },
        data: { stripeCustomerId: 'cus_later' },
      });
      const retried = await ctx
        .http()
        .post(`${API}/admin/webhook-events/${stored.id}/retry`)
        .set(root.auth)
        .expect(200);
      expect(retried.body.status).toBe(WebhookEventStatus.PROCESSED);

      const notRetryable = await ctx
        .http()
        .post(`${API}/admin/webhook-events/${stored.id}/retry`)
        .set(root.auth)
        .expect(409);
      expect(notRetryable.body.code).toBe('WEBHOOK_EVENT_NOT_RETRYABLE');
    });

    it('never acknowledges an event another worker holds; re-claims it once the lock is stale', async () => {
      // Regression for a review finding: a fresh PENDING lock used to be answered 200.
      const event = stripeEvent('customer.subscription.created', subFor());
      stripeSubs.set(
        (event.data.object as Stripe.Subscription).id,
        event.data.object as Stripe.Subscription,
      );
      await ctx.prisma.webhookEvent.create({
        data: {
          stripeEventId: event.id,
          type: 'customer.subscription.created',
          status: WebhookEventStatus.PENDING,
          payload: event as any,
          eventCreatedAt: new Date(),
        },
      });
      const inFlight = await send(event).expect(409);
      expect(inFlight.body.code).toBe('WEBHOOK_EVENT_IN_PROGRESS');

      // Prisma stores UTC; never use SQL now() here (it depends on the DB session timezone).
      await ctx.prisma.webhookEvent.update({
        where: { stripeEventId: event.id },
        data: { updatedAt: new Date(Date.now() - 10 * 60_000) },
      });
      expect((await send(event).expect(200)).body.duplicate).toBeUndefined();
      expect(await ctx.prisma.subscription.count()).toBe(1);
    });

    it('SUPER_ADMIN can recover an event stuck in PENDING (dead worker)', async () => {
      const root = await createSuperAdmin(ctx);
      const sub = subFor();
      stripeSubs.set(sub.id, sub);
      const event = stripeEvent('customer.subscription.created', sub);
      const stuck = await ctx.prisma.webhookEvent.create({
        data: {
          stripeEventId: event.id,
          type: event.type,
          status: WebhookEventStatus.PENDING,
          payload: event as any,
          eventCreatedAt: new Date(),
          updatedAt: new Date(Date.now() - 30 * 60_000),
        },
      });
      const metrics = await ctx
        .http()
        .get(`${API}/admin/metrics`)
        .set(root.auth)
        .expect(200);
      expect(metrics.body.webhooks.stuckPending).toBe(1);

      const retried = await ctx
        .http()
        .post(`${API}/admin/webhook-events/${stuck.id}/retry`)
        .set(root.auth)
        .expect(200);
      expect(retried.body.status).toBe(WebhookEventStatus.PROCESSED);
      expect(await ctx.prisma.subscription.count()).toBe(1);
    });

    it('stores unhandled event types as IGNORED', async () => {
      const event = stripeEvent('customer.created', {
        id: 'cus_x',
        object: 'customer',
      });
      await send(event).expect(200);
      const stored = await ctx.prisma.webhookEvent.findUniqueOrThrow({
        where: { stripeEventId: event.id },
      });
      expect(stored).toMatchObject({
        status: WebhookEventStatus.IGNORED,
        notes: 'unhandled event type customer.created',
      });
    });
  });
});

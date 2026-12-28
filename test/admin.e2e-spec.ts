import { BillingInterval, SubscriptionStatus } from '@prisma/client';
import { TEST_PASSWORD } from './utils/constants';
import {
  API,
  addUser,
  createPlan,
  createSubscription,
  createSuperAdmin,
  linkCustomer,
  registerCompany,
  Session,
} from './utils/factories';
import { stripeSubscription } from './utils/stripe-fixtures';
import { createTestApp, resetDatabase, TestContext } from './utils/test-app';

describe('Platform admin (e2e)', () => {
  let ctx: TestContext;
  let root: Session;

  beforeAll(async () => {
    ctx = await createTestApp();
  });
  beforeEach(async () => {
    await resetDatabase(ctx);
    ctx.stripe.reset();
    root = await createSuperAdmin(ctx);
  });
  afterAll(() => ctx.app.close());

  it('computes MRR per currency from ACTIVE and PAST_DUE subscriptions only', async () => {
    const monthly = await createPlan(ctx.prisma, { unitAmount: 1000 });
    const yearly = await createPlan(ctx.prisma, {
      unitAmount: 12000,
      interval: BillingInterval.YEAR,
    });
    const eur = await createPlan(ctx.prisma, {
      unitAmount: 500,
      currency: 'eur',
    });

    const c1 = await registerCompany(ctx);
    const c2 = await registerCompany(ctx);
    const c3 = await registerCompany(ctx);
    const c4 = await registerCompany(ctx);
    await createSubscription(ctx.prisma, {
      companyId: c1.user.companyId,
      planId: monthly.id,
      unitAmount: 1000,
    });
    await createSubscription(ctx.prisma, {
      companyId: c2.user.companyId,
      planId: yearly.id,
      unitAmount: 12000,
      interval: BillingInterval.YEAR,
      status: SubscriptionStatus.PAST_DUE,
    });
    await createSubscription(ctx.prisma, {
      companyId: c3.user.companyId,
      planId: eur.id,
      unitAmount: 500,
      currency: 'eur',
    });
    await createSubscription(ctx.prisma, {
      companyId: c4.user.companyId,
      planId: monthly.id,
      unitAmount: 1000,
      status: SubscriptionStatus.TRIALING,
    });

    const res = await ctx
      .http()
      .get(`${API}/admin/metrics`)
      .set(root.auth)
      .expect(200);
    expect(res.body.mrr).toEqual({ usd: 2000, eur: 500 }); // 1000 + 12000/12; trialing excluded
    expect(res.body.subscriptionsByStatus).toMatchObject({
      ACTIVE: 2,
      PAST_DUE: 1,
      TRIALING: 1,
      CANCELED: 0,
    });
    expect(res.body.activeCompanies).toBe(5); // 4 tenants + platform company
    expect(res.body.lastReconciliation).toBeNull();
  });

  it('lists companies with their current subscription and supports search', async () => {
    const plan = await createPlan(ctx.prisma, { name: 'Pro' });
    const acme = await registerCompany(ctx, { companyName: 'Acme Corp' });
    await registerCompany(ctx, { companyName: 'Globex' });
    await createSubscription(ctx.prisma, {
      companyId: acme.user.companyId,
      planId: plan.id,
    });

    const res = await ctx
      .http()
      .get(`${API}/admin/companies?search=acme`)
      .set(root.auth)
      .expect(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0]).toMatchObject({
      name: 'Acme Corp',
      userCount: 1,
      currentSubscription: { status: 'ACTIVE', plan: { name: 'Pro' } },
    });
  });

  it('deactivating a company blocks sign-in, kills sessions, and keeps its data', async () => {
    const tenant = await registerCompany(ctx, { email: 'owner@tenant.test' });
    const member = await addUser(ctx, tenant);

    await ctx
      .http()
      .post(`${API}/admin/companies/${tenant.user.companyId}/deactivate`)
      .set(root.auth)
      .expect(200);

    await ctx.http().get(`${API}/auth/me`).set(member.auth).expect(401);
    await ctx
      .http()
      .post(`${API}/auth/refresh`)
      .send({ refreshToken: tenant.refreshToken })
      .expect(401);
    const login = await ctx
      .http()
      .post(`${API}/auth/login`)
      .send({ email: 'owner@tenant.test', password: TEST_PASSWORD })
      .expect(403);
    expect(login.body.code).toBe('ACCOUNT_DEACTIVATED');
    expect(
      await ctx.prisma.user.count({
        where: { companyId: tenant.user.companyId },
      }),
    ).toBe(2);

    await ctx
      .http()
      .post(`${API}/admin/companies/${tenant.user.companyId}/reactivate`)
      .set(root.auth)
      .expect(200);
    await ctx
      .http()
      .post(`${API}/auth/login`)
      .send({ email: 'owner@tenant.test', password: TEST_PASSWORD })
      .expect(200);
  });

  it('cannot deactivate its own platform company', async () => {
    const res = await ctx
      .http()
      .post(`${API}/admin/companies/${root.user.companyId}/deactivate`)
      .set(root.auth)
      .expect(409);
    expect(res.body.code).toBe('CANNOT_DEACTIVATE_OWN_COMPANY');
  });

  it('reconciliation re-syncs Stripe subscriptions and reports what it could not map', async () => {
    const plan = await createPlan(ctx.prisma);
    const tenant = await registerCompany(ctx);
    const customer = await linkCustomer(ctx.prisma, tenant.user.companyId);
    const orphanLocal = await createSubscription(ctx.prisma, {
      companyId: tenant.user.companyId,
      planId: plan.id,
      stripeSubscriptionId: 'sub_only_local',
    });

    const known = stripeSubscription({
      customer,
      priceId: plan.stripePriceId!,
      productId: plan.stripeProductId!,
    });
    const unknown = stripeSubscription({
      customer: 'cus_elsewhere',
      priceId: 'price_z',
      productId: 'prod_z',
    });
    (ctx.stripe.retrieveSubscription as jest.Mock).mockImplementation(
      async (id: string) => (id === known.id ? known : unknown),
    );
    (ctx.stripe.listAllSubscriptions as jest.Mock).mockImplementation(
      async function* () {
        yield known;
        yield unknown;
      },
    );

    const res = await ctx
      .http()
      .post(`${API}/admin/reconciliation/run`)
      .set(root.auth)
      .send({})
      .expect(200);
    expect(res.body).toMatchObject({ checked: 2, created: 1, errors: [] });
    expect(res.body.skipped).toHaveLength(1);
    expect(res.body.skipped[0].stripeSubscriptionId).toBe(unknown.id);
    expect(res.body.missingInStripe).toEqual([
      orphanLocal.stripeSubscriptionId,
    ]);

    // Idempotent: a second run changes nothing.
    const again = await ctx
      .http()
      .post(`${API}/admin/reconciliation/run`)
      .set(root.auth)
      .send({})
      .expect(200);
    expect(again.body).toMatchObject({ created: 0, updated: 0, unchanged: 1 });
    expect(
      await ctx.prisma.auditLog.count({
        where: { action: 'billing.reconciliation_run' },
      }),
    ).toBe(2);

    // The admin overview shows the latest run.
    const metrics = await ctx
      .http()
      .get(`${API}/admin/metrics`)
      .set(root.auth)
      .expect(200);
    expect(metrics.body.lastReconciliation).toMatchObject({
      at: expect.any(String),
      trigger: 'manual',
      summary: { checked: 2, created: 0, unchanged: 1, missingInStripe: 1 },
    });
  });

  it('filters audit logs by actor type and date range (platform and company views)', async () => {
    const plan = await createPlan(ctx.prisma, {
      features: { maxUsers: 10, auditLog: true },
    });
    const tenant = await registerCompany(ctx);
    await createSubscription(ctx.prisma, {
      companyId: tenant.user.companyId,
      planId: plan.id,
    });
    await addUser(ctx, tenant);
    // One old SYSTEM entry for this company.
    await ctx.prisma.auditLog.create({
      data: {
        companyId: tenant.user.companyId,
        actorType: 'SYSTEM',
        action: 'test.old_event',
        entityType: 'System',
        createdAt: new Date('2026-01-15T10:00:00Z'),
      },
    });
    const q = (path: string, params: string) =>
      ctx
        .http()
        .get(`${API}/${path}?${params}`)
        .set(path.startsWith('admin') ? root.auth : tenant.auth);

    const system = await q(
      'admin/audit-logs',
      `companyId=${tenant.user.companyId}&actorType=system`,
    ).expect(200);
    expect(system.body.data.map((e: any) => e.action)).toEqual([
      'test.old_event',
    ]);

    const january = await q(
      'audit-logs',
      'from=2026-01-01&to=2026-02-01',
    ).expect(200);
    expect(january.body.data.map((e: any) => e.action)).toEqual([
      'test.old_event',
    ]);
    const recentUsers = await q(
      'audit-logs',
      `actorType=USER&from=2026-02-01`,
    ).expect(200);
    expect(recentUsers.body.data.map((e: any) => e.action)).toEqual(
      expect.arrayContaining(['company.registered', 'user.created']),
    );
    expect(recentUsers.body.data.map((e: any) => e.action)).not.toContain(
      'test.old_event',
    );

    const backwards = await q(
      'audit-logs',
      'from=2026-02-01&to=2026-01-01',
    ).expect(400);
    expect(backwards.body.code).toBe('VALIDATION_ERROR');
  });

  it('exposes the platform-wide audit log with filters', async () => {
    const tenant = await registerCompany(ctx);
    await addUser(ctx, tenant);
    const res = await ctx
      .http()
      .get(
        `${API}/admin/audit-logs?companyId=${tenant.user.companyId}&action=user.created`,
      )
      .set(root.auth)
      .expect(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0]).toMatchObject({
      action: 'user.created',
      actorType: 'USER',
      actor: { id: tenant.user.id },
    });
    expect(res.body.data[0].requestId).toBeTruthy();
  });

  it("does not reveal the platform operator's identity in a tenant's audit log", async () => {
    // Regression for a review finding.
    const tenant = await registerCompany(ctx);
    const plan = await createPlan(ctx.prisma, { features: { auditLog: true } });
    await createSubscription(ctx.prisma, {
      companyId: tenant.user.companyId,
      planId: plan.id,
    });
    await ctx
      .http()
      .post(`${API}/admin/companies/${tenant.user.companyId}/deactivate`)
      .set(root.auth)
      .expect(200);
    await ctx
      .http()
      .post(`${API}/admin/companies/${tenant.user.companyId}/reactivate`)
      .set(root.auth)
      .expect(200);
    const again = await ctx
      .http()
      .post(`${API}/auth/login`)
      .send({ email: tenant.user.email, password: TEST_PASSWORD })
      .expect(200);

    const res = await ctx
      .http()
      .get(`${API}/audit-logs?action=company.reactivated`)
      .set('Authorization', `Bearer ${again.body.accessToken}`)
      .expect(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].actor).toEqual({
      id: null,
      email: null,
      name: 'Platform operator',
    });
    expect(res.body.data[0].actorUserId).toBeNull();
    expect(JSON.stringify(res.body)).not.toContain(root.user.email);

    // The platform view still shows who did it.
    const platform = await ctx
      .http()
      .get(`${API}/admin/audit-logs?action=company.reactivated`)
      .set(root.auth)
      .expect(200);
    expect(platform.body.data[0].actor.id).toBe(root.user.id);
  });
});

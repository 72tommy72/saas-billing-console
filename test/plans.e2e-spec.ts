import {
  API,
  createPlan,
  createSuperAdmin,
  registerCompany,
  Session,
} from './utils/factories';
import { createTestApp, resetDatabase, TestContext } from './utils/test-app';

describe('Plans catalogue (e2e)', () => {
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

  const validPlan = {
    name: 'Pro',
    description: 'For growing teams',
    unitAmount: 2900,
    currency: 'USD',
    interval: 'month',
    trialDays: 14,
    features: { maxUsers: 10, auditLog: true },
  };

  it('lets SUPER_ADMIN create a plan mirrored to a Stripe product + price (minor units)', async () => {
    const res = await ctx
      .http()
      .post(`${API}/plans`)
      .set(root.auth)
      .send(validPlan)
      .expect(201);
    expect(res.body).toMatchObject({
      name: 'Pro',
      unitAmount: 2900,
      currency: 'usd',
      interval: 'MONTH',
      trialDays: 14,
      isActive: true,
    });
    expect(res.body.stripePriceId).toMatch(/^price_/);
    expect(ctx.stripe.createProductWithPrice).toHaveBeenCalledWith(
      expect.objectContaining({
        planId: res.body.id,
        price: { unitAmount: 2900, currency: 'usd', interval: 'MONTH' },
      }),
    );
  });

  it('forbids tenant admins from managing plans', async () => {
    const admin = await registerCompany(ctx);
    await ctx
      .http()
      .post(`${API}/plans`)
      .set(admin.auth)
      .send(validPlan)
      .expect(403);
  });

  it.each([
    [{ unitAmount: 29.99 }, 'unitAmount'],
    [{ unitAmount: -1 }, 'unitAmount'],
    [{ currency: 'dollars' }, 'currency'],
    [{ interval: 'fortnight' }, 'interval'],
    [{ features: { 'bad key!': true } }, 'features.bad key!'],
  ])('rejects invalid input %j', async (patch, path) => {
    const res = await ctx
      .http()
      .post(`${API}/plans`)
      .set(root.auth)
      .send({ ...validPlan, ...patch })
      .expect(400);
    expect(res.body.details.map((d: any) => d.path)).toContain(path);
    expect(ctx.stripe.createProductWithPrice).not.toHaveBeenCalled();
  });

  it('rejects a duplicate plan name before calling Stripe', async () => {
    await createPlan(ctx.prisma, { name: 'Pro' });
    const res = await ctx
      .http()
      .post(`${API}/plans`)
      .set(root.auth)
      .send(validPlan)
      .expect(409);
    expect(res.body.code).toBe('PLAN_NAME_TAKEN');
    expect(ctx.stripe.createProductWithPrice).not.toHaveBeenCalled();
  });

  it('re-pricing creates a new Stripe price instead of mutating the old one', async () => {
    const plan = await createPlan(ctx.prisma, { unitAmount: 1000 });
    const res = await ctx
      .http()
      .patch(`${API}/plans/${plan.id}`)
      .set(root.auth)
      .send({ unitAmount: 1500 })
      .expect(200);
    expect(ctx.stripe.replacePrice).toHaveBeenCalledWith(
      expect.objectContaining({
        oldPriceId: plan.stripePriceId,
        price: expect.objectContaining({ unitAmount: 1500 }),
      }),
    );
    expect(res.body.stripePriceId).not.toBe(plan.stripePriceId);
    const audit = await ctx.prisma.auditLog.findFirst({
      where: { action: 'plan.repriced', entityId: plan.id },
    });
    expect(audit?.metadata).toMatchObject({
      from: { unitAmount: 1000 },
      to: { unitAmount: 1500 },
    });
  });

  it('a name change updates the Stripe product without creating a price', async () => {
    const plan = await createPlan(ctx.prisma);
    await ctx
      .http()
      .patch(`${API}/plans/${plan.id}`)
      .set(root.auth)
      .send({ name: 'Renamed' })
      .expect(200);
    expect(ctx.stripe.replacePrice).not.toHaveBeenCalled();
    expect(ctx.stripe.updateProduct).toHaveBeenCalledWith(
      plan.stripeProductId,
      expect.objectContaining({ name: 'Renamed' }),
    );
  });

  it('DELETE archives the plan: hidden publicly, kept for existing data', async () => {
    const plan = await createPlan(ctx.prisma, { name: 'Legacy' });
    const res = await ctx
      .http()
      .delete(`${API}/plans/${plan.id}`)
      .set(root.auth)
      .expect(200);
    expect(res.body.isActive).toBe(false);
    expect(await ctx.prisma.plan.count({ where: { id: plan.id } })).toBe(1);

    const publicList = await ctx.http().get(`${API}/plans`).expect(200);
    expect(publicList.body.map((p: any) => p.id)).not.toContain(plan.id);
    await ctx.http().get(`${API}/plans/${plan.id}`).expect(404);

    const adminList = await ctx
      .http()
      .get(`${API}/plans?includeInactive=true`)
      .set(root.auth)
      .expect(200);
    expect(adminList.body.map((p: any) => p.id)).toContain(plan.id);
  });

  it('the public catalogue is sorted by price and hides Stripe ids', async () => {
    await createPlan(ctx.prisma, { name: 'Business', unitAmount: 9900 });
    await createPlan(ctx.prisma, { name: 'Starter', unitAmount: 900 });
    const res = await ctx.http().get(`${API}/plans`).expect(200);
    expect(res.body.map((p: any) => p.name)).toEqual(['Starter', 'Business']);
    expect(res.body[0].stripePriceId).toBeUndefined();
    expect(res.body[0].features).toEqual({ maxUsers: 5, auditLog: true });
  });
});

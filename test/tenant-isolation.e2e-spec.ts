import { InvoiceStatus, PaymentStatus } from '@prisma/client';
import {
  API,
  addUser,
  createPlan,
  createSubscription,
  registerCompany,
  Session,
} from './utils/factories';
import { createTestApp, resetDatabase, TestContext } from './utils/test-app';

/**
 * Every tenant-owned resource must be invisible across companies: an id belonging to
 * another company behaves exactly like an id that does not exist (404), and lists only
 * ever contain the caller's own rows.
 */
describe('Tenant isolation (e2e)', () => {
  let ctx: TestContext;
  let a: Session;
  let b: Session;
  let bUser: Session;
  let bInvoiceId: string;
  let bPaymentId: string;

  beforeAll(async () => {
    ctx = await createTestApp();
  });
  afterAll(() => ctx.app.close());

  beforeEach(async () => {
    await resetDatabase(ctx);
    a = await registerCompany(ctx, { companyName: 'Company A' });
    b = await registerCompany(ctx, { companyName: 'Company B' });
    bUser = await addUser(ctx, b);

    const plan = await createPlan(ctx.prisma);
    const sub = await createSubscription(ctx.prisma, {
      companyId: b.user.companyId,
      planId: plan.id,
    });
    const invoice = await ctx.prisma.invoice.create({
      data: {
        companyId: b.user.companyId,
        subscriptionId: sub.id,
        stripeInvoiceId: 'in_b_1',
        status: InvoiceStatus.PAID,
        currency: 'usd',
        subtotal: 2900,
        total: 2900,
        amountDue: 2900,
        amountPaid: 2900,
        amountRemaining: 0,
      },
    });
    bInvoiceId = invoice.id;
    const payment = await ctx.prisma.payment.create({
      data: {
        companyId: b.user.companyId,
        invoiceId: invoice.id,
        stripePaymentId: 'pi_b_1',
        amount: 2900,
        currency: 'usd',
        status: PaymentStatus.SUCCEEDED,
      },
    });
    bPaymentId = payment.id;
  });

  it("cannot read, update or delete another company's user", async () => {
    await ctx
      .http()
      .get(`${API}/users/${bUser.user.id}`)
      .set(a.auth)
      .expect(404);
    await ctx
      .http()
      .patch(`${API}/users/${bUser.user.id}`)
      .set(a.auth)
      .send({ name: 'Hacked', password: 'Hacked123' })
      .expect(404);
    await ctx
      .http()
      .delete(`${API}/users/${bUser.user.id}`)
      .set(a.auth)
      .expect(404);

    const untouched = await ctx.prisma.user.findUniqueOrThrow({
      where: { id: bUser.user.id },
    });
    expect(untouched.name).toBe('Team Member');
  });

  it('lists only the caller’s own users', async () => {
    const res = await ctx.http().get(`${API}/users`).set(a.auth).expect(200);
    expect(res.body.data.map((u: any) => u.companyId)).toEqual([
      a.user.companyId,
    ]);
  });

  it("cannot read another company's payments, invoices or subscriptions", async () => {
    await ctx
      .http()
      .get(`${API}/payments/${bPaymentId}`)
      .set(a.auth)
      .expect(404);
    await ctx
      .http()
      .get(`${API}/billing/invoices/${bInvoiceId}`)
      .set(a.auth)
      .expect(404);

    const payments = await ctx
      .http()
      .get(`${API}/payments`)
      .set(a.auth)
      .expect(200);
    const invoices = await ctx
      .http()
      .get(`${API}/billing/invoices`)
      .set(a.auth)
      .expect(200);
    const subs = await ctx
      .http()
      .get(`${API}/subscriptions`)
      .set(a.auth)
      .expect(200);
    expect(payments.body.data).toHaveLength(0);
    expect(invoices.body.data).toHaveLength(0);
    expect(subs.body.data).toHaveLength(0);
    await ctx
      .http()
      .get(`${API}/subscriptions/current`)
      .set(a.auth)
      .expect(404);

    // ...while company B sees its own data.
    const own = await ctx
      .http()
      .get(`${API}/payments/${bPaymentId}`)
      .set(b.auth)
      .expect(200);
    expect(own.body.amount).toBe(2900);
  });

  it('a cursor from another tenant never leaks rows', async () => {
    const res = await ctx
      .http()
      .get(`${API}/payments?cursor=${bPaymentId}`)
      .set(a.auth)
      .expect(200);
    expect(res.body.data).toHaveLength(0);
  });

  it('company endpoints always resolve to the caller’s own company', async () => {
    const res = await ctx.http().get(`${API}/company`).set(a.auth).expect(200);
    expect(res.body.name).toBe('Company A');
    await ctx
      .http()
      .patch(`${API}/company`)
      .set(a.auth)
      .send({ name: 'Renamed A' })
      .expect(200);
    const bCompany = await ctx.prisma.company.findUniqueOrThrow({
      where: { id: b.user.companyId },
    });
    expect(bCompany.name).toBe('Company B');
  });

  it('tenant admins cannot reach platform admin endpoints', async () => {
    for (const path of [
      'metrics',
      'companies',
      'webhook-events',
      'audit-logs',
    ]) {
      await ctx.http().get(`${API}/admin/${path}`).set(a.auth).expect(403);
    }
    await ctx
      .http()
      .post(`${API}/admin/reconciliation/run`)
      .set(a.auth)
      .send({})
      .expect(403);
  });

  it('rejects malformed ids before touching the database', async () => {
    const res = await ctx
      .http()
      .get(`${API}/users/not-a-uuid`)
      .set(a.auth)
      .expect(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
  });
});

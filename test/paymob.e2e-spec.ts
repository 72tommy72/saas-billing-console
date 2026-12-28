import {
  BillingInterval,
  InvoiceStatus,
  PaymentStatus,
  SubscriptionStatus,
} from '@prisma/client';
import { createHmac } from 'node:crypto';
import { transactionHmac } from '../src/modules/payments/paymob-signature';
import { API, createPlan, registerCompany, Session } from './utils/factories';
import type { TestContext } from './utils/test-app';

const HMAC_SECRET = 'e2e-paymob-hmac-secret';

/** A successful Paymob transaction for `reference`, signed the way Paymob signs it. */
function paymobCallback(
  reference: string,
  overrides: Record<string, unknown> = {},
) {
  const transaction = {
    id: 5550001,
    amount_cents: 49900,
    created_at: '2026-12-20T10:00:00.000000',
    currency: 'EGP',
    error_occured: false,
    has_parent_transaction: false,
    integration_id: 4569876,
    is_3d_secure: true,
    is_auth: false,
    is_capture: false,
    is_refunded: false,
    is_standalone_payment: true,
    is_voided: false,
    order: { id: 9001, merchant_order_id: reference },
    owner: 4705,
    pending: false,
    source_data: { pan: 2346, sub_type: 'MasterCard', type: 'card' },
    success: true,
    ...overrides,
  };
  return { body: { type: 'TRANSACTION', obj: transaction }, transaction };
}

describe('Paymob checkout and callback (e2e)', () => {
  let ctx: TestContext;
  let admin: Session;
  let planId: string;
  const fetchMock = jest.fn();
  let resetDb: typeof import('./utils/test-app').resetDatabase;

  beforeAll(async () => {
    process.env.PAYMENT_PROVIDER = 'paymob';
    process.env.PAYMOB_SECRET_KEY = 'egy_sk_test_e2e';
    process.env.PAYMOB_PUBLIC_KEY = 'egy_pk_test_e2e';
    process.env.PAYMOB_HMAC_SECRET = HMAC_SECRET;
    process.env.PAYMOB_INTEGRATION_IDS = '4569876';
    process.env.PAYMOB_CURRENCY = 'EGP';
    process.env.API_PUBLIC_URL = 'https://api.e2e.test';
    // ConfigModule.forRoot() snapshots process.env when AppModule is imported, so the
    // provider variables are set first and the app is imported afterwards.
    const { createTestApp, resetDatabase } = await import('./utils/test-app');
    resetDb = resetDatabase;
    ctx = await createTestApp();
  });

  beforeEach(async () => {
    await resetDb(ctx);
    admin = await registerCompany(ctx, { companyName: 'Nile Labs' });
    // Paymob needs a phone number on the payment record; the profile supplies it.
    await ctx.prisma.company.update({
      where: { id: admin.user.companyId },
      data: { phone: '+201234567890', address: '12 Corniche El Nil' },
    });
    const plan = await createPlan(ctx.prisma, {
      name: `Starter EGP ${Date.now()}`,
      unitAmount: 49900,
      currency: 'egp',
      interval: BillingInterval.MONTH,
      stripeProductId: null,
      stripePriceId: null,
    });
    planId = plan.id;

    fetchMock.mockReset();
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({
          id: 'pi_e2e_1',
          client_secret: 'csk_e2e_1',
          intention_order_id: 77,
        }),
        { status: 201, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;
  });

  afterAll(() => ctx.app.close());

  it('reports the provider and its mode to the console', async () => {
    const res = await ctx
      .http()
      .get(`${API}/billing/payment-provider`)
      .set(admin.auth)
      .expect(200);
    expect(res.body).toMatchObject({
      provider: 'paymob',
      mode: 'test',
      configured: true,
      currency: 'EGP',
    });
    expect(res.body.note).toMatch(/no money moves/i);
  });

  it('starts a real Paymob checkout priced from the plan', async () => {
    const res = await ctx
      .http()
      .post(`${API}/billing/checkout`)
      .set(admin.auth)
      .send({ planId })
      .expect(201);

    expect(res.body.provider).toBe('paymob');
    expect(res.body.url).toBe(
      'https://eg.checkout.paymob.com/?publicKey=egy_pk_test_e2e&clientSecret=csk_e2e_1',
    );
    expect(res.body.sessionId).toMatch(/^sbp1\./);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://accept.paymob.com/v1/intention/');
    const body = JSON.parse(init.body as string);
    expect(body).toMatchObject({
      amount: 49900,
      currency: 'EGP',
      payment_methods: [4569876],
      notification_url: 'https://api.e2e.test/api/v1/webhooks/paymob',
    });
    expect(body.redirection_url).toContain(
      `/billing/success?session_id=${encodeURIComponent(res.body.sessionId)}`,
    );
    expect(body.special_reference).toBe(res.body.sessionId);
  });

  it('activates the subscription from the verified callback and refuses a replay', async () => {
    const started = await ctx
      .http()
      .post(`${API}/billing/checkout`)
      .set(admin.auth)
      .send({ planId })
      .expect(201);
    const reference = started.body.sessionId as string;

    const { body, transaction } = paymobCallback(reference);
    const hmac = transactionHmac(transaction, HMAC_SECRET);

    await ctx
      .http()
      .post(`${API}/webhooks/paymob?hmac=${hmac}`)
      .send(body)
      .expect(200);

    const subscription = await ctx.prisma.subscription.findFirstOrThrow({
      where: { companyId: admin.user.companyId },
    });
    expect(subscription.status).toBe(SubscriptionStatus.ACTIVE);
    expect(subscription.stripeSubscriptionId).toBe(`paymob:sub:${reference}`);
    expect(subscription.unitAmount).toBe(49900);
    expect(subscription.currency).toBe('egp');

    const invoice = await ctx.prisma.invoice.findFirstOrThrow({
      where: { companyId: admin.user.companyId },
      include: { lines: true, payments: true },
    });
    expect(invoice.status).toBe(InvoiceStatus.PAID);
    expect(invoice.amountPaid).toBe(49900);
    expect(invoice.amountRemaining).toBe(0);
    expect(invoice.lines).toHaveLength(1);
    expect(invoice.payments[0]).toMatchObject({
      status: PaymentStatus.SUCCEEDED,
      amount: 49900,
      stripePaymentId: 'paymob:txn:5550001',
    });

    // Paymob retries a callback it did not see acknowledged; a replay changes nothing.
    const replay = await ctx
      .http()
      .post(`${API}/webhooks/paymob?hmac=${hmac}`)
      .send(body)
      .expect(200);
    expect(replay.body).toMatchObject({ received: true, duplicate: true });
    expect(
      await ctx.prisma.subscription.count({
        where: { companyId: admin.user.companyId },
      }),
    ).toBe(1);

    const status = await ctx
      .http()
      .get(`${API}/billing/checkout/${encodeURIComponent(reference)}`)
      .set(admin.auth)
      .expect(200);
    expect(status.body).toMatchObject({
      checkoutStatus: 'complete',
      subscriptionStatus: SubscriptionStatus.ACTIVE,
    });
  });

  it('rejects a callback whose signature does not match, leaving the database untouched', async () => {
    const started = await ctx
      .http()
      .post(`${API}/billing/checkout`)
      .set(admin.auth)
      .send({ planId })
      .expect(201);
    const { body } = paymobCallback(started.body.sessionId);
    const forged = createHmac('sha512', 'not-the-secret')
      .update('anything')
      .digest('hex');

    await ctx
      .http()
      .post(`${API}/webhooks/paymob?hmac=${forged}`)
      .send(body)
      .expect(400);

    expect(
      await ctx.prisma.subscription.count({
        where: { companyId: admin.user.companyId },
      }),
    ).toBe(0);
    expect(
      await ctx.prisma.payment.count({
        where: { companyId: admin.user.companyId },
      }),
    ).toBe(0);
  });

  it('records a failed payment as ignored and creates no subscription', async () => {
    const started = await ctx
      .http()
      .post(`${API}/billing/checkout`)
      .set(admin.auth)
      .send({ planId })
      .expect(201);
    const { body, transaction } = paymobCallback(started.body.sessionId, {
      success: false,
    });

    await ctx
      .http()
      .post(
        `${API}/webhooks/paymob?hmac=${transactionHmac(transaction, HMAC_SECRET)}`,
      )
      .send(body)
      .expect(200);

    expect(
      await ctx.prisma.subscription.count({
        where: { companyId: admin.user.companyId },
      }),
    ).toBe(0);
    const event = await ctx.prisma.webhookEvent.findFirstOrThrow({
      where: { stripeEventId: 'paymob:5550001' },
    });
    expect(event.status).toBe('IGNORED');
    expect(event.notes).toContain('not completed');
  });
});

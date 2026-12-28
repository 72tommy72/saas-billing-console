import { ConfigService } from '@nestjs/config';
import {
  BillingInterval,
  InvoiceStatus,
  PaymentStatus,
  Plan,
  Role,
  SubscriptionStatus,
} from '@prisma/client';
import type { AuthUser } from '../../common/app-request';
import type { EnvVars } from '../../config/env.validation';
import { PaymobClient } from './paymob.client';
import {
  decodeReference,
  encodeReference,
  PaymobCheckoutService,
  paymobSubscriptionId,
} from './paymob-checkout.service';
import { PaymobSettings } from './paymob.settings';

const COMPANY_ID = '11111111-1111-4111-8111-111111111111';
const PLAN_ID = '22222222-2222-4222-8222-222222222222';
const USER_ID = '33333333-3333-4333-8333-333333333333';

const actor: AuthUser = {
  id: USER_ID,
  email: 'admin@acme.test',
  name: 'Admin',
  role: Role.ADMIN,
  companyId: COMPANY_ID,
  mfaEnabled: false,
};

const plan = {
  id: PLAN_ID,
  name: 'Starter',
  description: 'For small teams',
  unitAmount: 49900,
  currency: 'egp',
  interval: BillingInterval.MONTH,
  trialDays: null,
  isActive: true,
  features: {},
  stripeProductId: null,
  stripePriceId: null,
  createdAt: new Date(),
  updatedAt: new Date(),
} as Plan;

function settings(overrides: Partial<Record<string, string>> = {}) {
  return new PaymobSettings(
    new ConfigService<EnvVars, true>({
      PAYMOB_API_BASE: 'https://accept.paymob.test',
      PAYMOB_CHECKOUT_BASE: 'https://eg.checkout.paymob.test/',
      PAYMOB_SECRET_KEY: 'egy_sk_test_secret',
      PAYMOB_PUBLIC_KEY: 'egy_pk_test_public',
      PAYMOB_HMAC_SECRET: 'hmac-secret',
      PAYMOB_INTEGRATION_IDS: '4569876',
      PAYMOB_CURRENCY: 'egp',
      ...overrides,
    }),
  );
}

function setup(overrides: Partial<Record<string, string>> = {}) {
  const prisma = {
    subscription: { findFirst: jest.fn(), findUnique: jest.fn() },
    company: { findUniqueOrThrow: jest.fn() },
  };
  const client = {
    createIntention: jest.fn().mockResolvedValue({
      id: 'int_1',
      clientSecret: 'cs_1',
      orderId: 7,
    }),
    checkoutUrl: jest
      .fn()
      .mockReturnValue('https://eg.checkout.paymob.test/?publicKey=pk'),
  };
  const audit = { record: jest.fn() };
  const service = new PaymobCheckoutService(
    prisma as never,
    settings(overrides),
    client as unknown as PaymobClient,
    audit as never,
    new ConfigService<EnvVars, true>({
      FRONTEND_URL: 'https://console.test',
      API_PUBLIC_URL: 'https://api.test/',
    }),
  );
  return { service, prisma, client, audit };
}

describe('Paymob checkout reference', () => {
  it('round-trips the company, plan and user it was built from', () => {
    const reference = encodeReference({
      companyId: COMPANY_ID,
      planId: PLAN_ID,
      userId: USER_ID,
    });
    expect(reference).toMatch(/^sbp1\.[A-Za-z0-9_-]+$/);
    expect(decodeReference(reference)).toEqual({
      companyId: COMPANY_ID,
      planId: PLAN_ID,
      userId: USER_ID,
    });
  });

  it('refuses anything it did not mint', () => {
    expect(decodeReference('cs_test_123')).toBeNull();
    expect(decodeReference('sbp1.not-base64-json')).toBeNull();
    expect(
      decodeReference(
        'sbp1.' + Buffer.from('["a","b","c"]').toString('base64url'),
      ),
    ).toBeNull();
    expect(decodeReference(undefined)).toBeNull();
  });
});

describe('Paymob checkout start', () => {
  it('refuses to start when the Paymob keys are missing', async () => {
    const { service } = setup({ PAYMOB_SECRET_KEY: '' });
    await expect(service.start(actor, plan)).rejects.toMatchObject({
      status: 503,
      response: { code: 'PAYMENT_PROVIDER_NOT_CONFIGURED' },
    });
  });

  it('refuses a plan priced in another currency than the Paymob account', async () => {
    const { service } = setup({ PAYMOB_CURRENCY: 'egp' });
    await expect(
      service.start(actor, { ...plan, currency: 'usd' }),
    ).rejects.toMatchObject({
      status: 409,
      response: { code: 'PLAN_CURRENCY_NOT_SUPPORTED' },
    });
  });

  it('asks for a phone number instead of inventing one for the payment record', async () => {
    const { service, prisma } = setup();
    prisma.subscription.findFirst.mockResolvedValue(null);
    prisma.company.findUniqueOrThrow.mockResolvedValue({
      id: COMPANY_ID,
      name: 'Acme Inc',
      email: 'billing@acme.test',
      phone: null,
      address: null,
    });
    await expect(service.start(actor, plan)).rejects.toMatchObject({
      status: 409,
      response: { code: 'COMPANY_PHONE_REQUIRED' },
    });
  });

  it('prices the intention from the plan and returns the hosted checkout URL', async () => {
    const { service, prisma, client, audit } = setup();
    prisma.subscription.findFirst.mockResolvedValue(null);
    prisma.company.findUniqueOrThrow.mockResolvedValue({
      id: COMPANY_ID,
      name: 'Acme Inc',
      email: 'billing@acme.test',
      phone: '+201234567890',
      address: '1 Nile St',
    });

    const started = await service.start(actor, plan);

    expect(started.provider).toBe('paymob');
    expect(started.url).toBe('https://eg.checkout.paymob.test/?publicKey=pk');
    const sent = client.createIntention.mock.calls[0][0];
    expect(sent.amount).toBe(49900);
    expect(sent.currency).toBe('EGP');
    expect(sent.notificationUrl).toBe(
      'https://api.test/api/v1/webhooks/paymob',
    );
    expect(sent.redirectionUrl).toBe(
      `https://console.test/billing/success?session_id=${encodeURIComponent(started.sessionId)}`,
    );
    expect(decodeReference(sent.specialReference)).toEqual({
      companyId: COMPANY_ID,
      planId: PLAN_ID,
      userId: USER_ID,
    });
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'billing.checkout_started' }),
    );
  });

  it('reports a company that already subscribes instead of billing it twice', async () => {
    const { service, prisma } = setup();
    prisma.subscription.findFirst.mockResolvedValue({ id: 'sub_1' });
    await expect(service.start(actor, plan)).rejects.toMatchObject({
      status: 409,
      response: { code: 'SUBSCRIPTION_ALREADY_ACTIVE' },
    });
  });
});

describe('Paymob checkout status', () => {
  it('reports complete once the subscription exists for that reference', async () => {
    const { service, prisma } = setup();
    const reference = encodeReference({
      companyId: COMPANY_ID,
      planId: PLAN_ID,
      userId: USER_ID,
    });
    prisma.subscription.findUnique.mockResolvedValue({
      status: SubscriptionStatus.ACTIVE,
    });
    await expect(service.status(actor, reference)).resolves.toEqual({
      checkoutStatus: 'complete',
      providerSubscriptionId: paymobSubscriptionId(reference),
      subscriptionStatus: SubscriptionStatus.ACTIVE,
    });
  });

  it('reports open while no subscription exists yet', async () => {
    const { service, prisma } = setup();
    const reference = encodeReference({
      companyId: COMPANY_ID,
      planId: PLAN_ID,
      userId: USER_ID,
    });
    prisma.subscription.findUnique.mockResolvedValue(null);
    await expect(service.status(actor, reference)).resolves.toEqual({
      checkoutStatus: 'open',
      providerSubscriptionId: null,
      subscriptionStatus: null,
    });
  });

  it("refuses another company's reference", async () => {
    const { service } = setup();
    const reference = encodeReference({
      companyId: '44444444-4444-4444-8444-444444444444',
      planId: PLAN_ID,
      userId: USER_ID,
    });
    await expect(service.status(actor, reference)).rejects.toMatchObject({
      status: 404,
    });
  });
});

describe('Applying a verified Paymob transaction', () => {
  const reference = {
    companyId: COMPANY_ID,
    planId: PLAN_ID,
    userId: USER_ID,
  };
  const transaction = {
    id: 987654,
    amount_cents: 49900,
    currency: 'EGP',
    created_at: '2026-12-20T10:00:00.000000',
    success: true,
    pending: false,
    error_occured: false,
  };

  function tx() {
    return {
      plan: { findUnique: jest.fn().mockResolvedValue(plan) },
      subscription: {
        findUnique: jest.fn().mockResolvedValue(null),
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({ id: 'sub_local_1' }),
      },
      invoice: { create: jest.fn().mockResolvedValue({ id: 'inv_local_1' }) },
      payment: { create: jest.fn().mockResolvedValue({ id: 'pay_local_1' }) },
    };
  }

  it('activates the subscription, the paid invoice and the payment', async () => {
    const { service, audit } = setup();
    const db = tx();

    const result = await service.apply(db as never, transaction, reference);

    expect(result.outcome).toBe('activated');
    const subscription = db.subscription.create.mock.calls[0][0].data;
    expect(subscription).toMatchObject({
      companyId: COMPANY_ID,
      planId: PLAN_ID,
      status: SubscriptionStatus.ACTIVE,
      unitAmount: 49900,
      currency: 'egp',
      stripeCustomerId: `paymob:customer:${COMPANY_ID}`,
    });
    expect(subscription.stripeSubscriptionId).toMatch(/^paymob:sub:sbp1\./);

    const invoice = db.invoice.create.mock.calls[0][0].data;
    expect(invoice).toMatchObject({
      status: InvoiceStatus.PAID,
      total: 49900,
      amountDue: 0,
      amountPaid: 49900,
      amountRemaining: 0,
      subscriptionId: 'sub_local_1',
    });
    expect(invoice.lines.create[0]).toMatchObject({
      description: 'Starter plan, first period',
      amount: 49900,
    });

    const payment = db.payment.create.mock.calls[0][0].data;
    expect(payment).toMatchObject({
      stripePaymentId: 'paymob:txn:987654',
      amount: 49900,
      status: PaymentStatus.SUCCEEDED,
      invoiceId: 'inv_local_1',
    });
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'billing.payment_succeeded' }),
      db,
    );
  });

  it('refuses a payment that does not match the plan price', async () => {
    const { service } = setup();
    const db = tx();

    const result = await service.apply(
      db as never,
      { ...transaction, amount_cents: 100 },
      reference,
    );

    expect(result.outcome).toBe('ignored');
    expect(result.notes).toContain('does not match the plan');
    expect(db.subscription.create).not.toHaveBeenCalled();
    expect(db.payment.create).not.toHaveBeenCalled();
  });

  it('is idempotent: a second callback cannot create a second subscription', async () => {
    const { service } = setup();
    const db = tx();
    db.subscription.findUnique.mockResolvedValue({ id: 'sub_local_1' });

    const result = await service.apply(db as never, transaction, reference);

    expect(result).toEqual({
      outcome: 'ignored',
      notes: 'checkout already applied',
    });
    expect(db.subscription.create).not.toHaveBeenCalled();
  });

  it('does not double-bill a company that already subscribes', async () => {
    const { service } = setup();
    const db = tx();
    db.subscription.findFirst.mockResolvedValue({ id: 'other_sub' });

    const result = await service.apply(db as never, transaction, reference);

    expect(result.outcome).toBe('ignored');
    expect(result.notes).toContain('already has a live subscription');
    expect(db.payment.create).not.toHaveBeenCalled();
  });
});

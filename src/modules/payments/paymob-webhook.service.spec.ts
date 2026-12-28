import { ConfigService } from '@nestjs/config';
import { Prisma, WebhookEventStatus } from '@prisma/client';
import type { EnvVars } from '../../config/env.validation';
import {
  encodeReference,
  PaymobCheckoutService,
} from './paymob-checkout.service';
import { transactionHmac } from './paymob-signature';
import { PaymobSettings } from './paymob.settings';
import { PaymobWebhookService } from './paymob-webhook.service';

const SECRET = 'hmac-secret';
const REFERENCE = encodeReference({
  companyId: '11111111-1111-4111-8111-111111111111',
  planId: '22222222-2222-4222-8222-222222222222',
  userId: '33333333-3333-4333-8333-333333333333',
});

const transaction = {
  id: 987654,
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
  order: { id: 1234, merchant_order_id: REFERENCE },
  owner: 4705,
  pending: false,
  source_data: { pan: 2346, sub_type: 'MasterCard', type: 'card' },
  success: true,
};

function setup() {
  const txUpdate = jest.fn().mockResolvedValue({});
  const prisma = {
    webhookEvent: {
      create: jest.fn().mockResolvedValue({ id: 'evt_1' }),
      updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      update: jest.fn().mockResolvedValue({}),
      findUniqueOrThrow: jest.fn(),
    },
    $transaction: jest.fn(),
  };
  prisma.$transaction.mockImplementation(
    (fn: (tx: unknown) => Promise<unknown>) =>
      fn({ webhookEvent: { update: txUpdate } }),
  );
  const checkout = {
    apply: jest
      .fn()
      .mockResolvedValue({ outcome: 'activated', notes: 'activated' }),
  };
  const service = new PaymobWebhookService(
    prisma as never,
    new PaymobSettings(
      new ConfigService<EnvVars, true>({
        PAYMOB_API_BASE: 'https://accept.paymob.test',
        PAYMOB_CHECKOUT_BASE: 'https://eg.checkout.paymob.test/',
        PAYMOB_SECRET_KEY: 'egy_sk_test_secret',
        PAYMOB_PUBLIC_KEY: 'egy_pk_test_public',
        PAYMOB_HMAC_SECRET: SECRET,
        PAYMOB_INTEGRATION_IDS: '4569876',
        PAYMOB_CURRENCY: 'egp',
      }),
    ),
    checkout as unknown as PaymobCheckoutService,
    new ConfigService<EnvVars, true>({ WEBHOOK_STALE_LOCK_MINUTES: '5' }),
  );
  return { service, prisma, checkout, txUpdate };
}

const body = (payload: unknown) => Buffer.from(JSON.stringify(payload));

describe('Paymob webhook', () => {
  it('rejects an empty body', async () => {
    const { service } = setup();
    await expect(service.receive(undefined, 'x')).rejects.toMatchObject({
      status: 400,
      response: { code: 'WEBHOOK_EMPTY_BODY' },
    });
  });

  it('rejects a callback with no signature', async () => {
    const { service } = setup();
    await expect(
      service.receive(body({ obj: transaction }), undefined),
    ).rejects.toMatchObject({
      status: 400,
      response: { code: 'WEBHOOK_SIGNATURE_MISSING' },
    });
  });

  it('rejects a callback whose HMAC does not match, before touching the database', async () => {
    const { service, prisma, checkout } = setup();
    await expect(
      service.receive(body({ obj: transaction }), 'deadbeef'),
    ).rejects.toMatchObject({
      status: 400,
      response: { code: 'WEBHOOK_SIGNATURE_INVALID' },
    });
    expect(prisma.webhookEvent.create).not.toHaveBeenCalled();
    expect(checkout.apply).not.toHaveBeenCalled();
  });

  it('applies a signed successful transaction', async () => {
    const { service, checkout, prisma, txUpdate } = setup();
    const hmac = transactionHmac(transaction, SECRET);

    await expect(
      service.receive(body({ type: 'TRANSACTION', obj: transaction }), hmac),
    ).resolves.toEqual({ received: true });

    expect(prisma.webhookEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          stripeEventId: 'paymob:987654',
          type: 'paymob.transaction.processed',
        }) as unknown,
      }),
    );
    expect(checkout.apply).toHaveBeenCalledWith(
      expect.anything(),
      transaction,
      {
        companyId: '11111111-1111-4111-8111-111111111111',
        planId: '22222222-2222-4222-8222-222222222222',
        userId: '33333333-3333-4333-8333-333333333333',
      },
    );
    expect(txUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: WebhookEventStatus.PROCESSED,
        }) as unknown,
      }),
    );
  });

  it('records a signed transaction that did not succeed as ignored', async () => {
    const { service, checkout, txUpdate } = setup();
    const failed = { ...transaction, success: false };

    await service.receive(
      body({ obj: failed }),
      transactionHmac(failed, SECRET),
    );

    expect(checkout.apply).not.toHaveBeenCalled();
    expect(txUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: WebhookEventStatus.IGNORED,
          notes: expect.stringContaining('not completed') as unknown,
        }) as unknown,
      }),
    );
  });

  it('acknowledges a duplicate delivery without applying it twice', async () => {
    const { service, prisma, checkout } = setup();
    prisma.webhookEvent.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('unique', {
        code: 'P2002',
        clientVersion: 'test',
      }),
    );
    prisma.webhookEvent.findUniqueOrThrow.mockResolvedValue({
      id: 'evt_1',
      status: WebhookEventStatus.PROCESSED,
    });

    await expect(
      service.receive(
        body({ obj: transaction }),
        transactionHmac(transaction, SECRET),
      ),
    ).resolves.toEqual({ received: true, duplicate: true });
    expect(checkout.apply).not.toHaveBeenCalled();
  });
});

import { ConfigService } from '@nestjs/config';
import type { EnvVars } from '../../config/env.validation';
import { PaymobClient, PaymobIntentionInput } from './paymob.client';
import { PaymobSettings } from './paymob.settings';

function settings(overrides: Partial<Record<string, string>> = {}) {
  return new PaymobSettings(
    new ConfigService<EnvVars, true>({
      PAYMOB_API_BASE: 'https://accept.paymob.test',
      PAYMOB_CHECKOUT_BASE: 'https://eg.checkout.paymob.test/',
      PAYMOB_SECRET_KEY: 'egy_sk_test_secret',
      PAYMOB_PUBLIC_KEY: 'egy_pk_test_public',
      PAYMOB_HMAC_SECRET: 'hmac-secret',
      PAYMOB_INTEGRATION_IDS: '4569876, 4569877',
      PAYMOB_CURRENCY: 'EGP',
      ...overrides,
    }),
  );
}

const input: PaymobIntentionInput = {
  amount: 49900,
  currency: 'EGP',
  items: [{ name: 'Starter', amount: 49900, quantity: 1 }],
  billingData: {
    firstName: 'Acme',
    lastName: 'Inc',
    email: 'billing@acme.test',
    phoneNumber: '+201234567890',
    street: 'NA',
    building: 'NA',
    floor: 'NA',
    apartment: 'NA',
    city: 'Cairo',
    state: 'Cairo',
    country: 'EGY',
  },
  specialReference: 'sbp1.abc',
  notificationUrl: 'https://api.test/webhooks/paymob',
  redirectionUrl: 'https://console.test/billing/success?session_id=sbp1.abc',
};

describe('Paymob client', () => {
  const original = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = original;
    jest.restoreAllMocks();
  });

  it('creates an intention with the secret key and our own correlation id', async () => {
    const fetchMock = jest.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          id: 'int_1',
          client_secret: 'cs_1',
          intention_order_id: 99,
        }),
        { status: 201, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const intention = await new PaymobClient(settings()).createIntention(input);

    expect(intention).toEqual({
      id: 'int_1',
      clientSecret: 'cs_1',
      orderId: 99,
    });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://accept.paymob.test/v1/intention/');
    expect((init.headers as Record<string, string>).Authorization).toBe(
      'Token egy_sk_test_secret',
    );
    const body = JSON.parse(init.body as string);
    expect(body).toMatchObject({
      amount: 49900,
      currency: 'EGP',
      payment_methods: [4569876, 4569877],
      special_reference: 'sbp1.abc',
      notification_url: 'https://api.test/webhooks/paymob',
    });
    expect(body.billing_data.phone_number).toBe('+201234567890');
  });

  it('builds the hosted checkout URL from the public key', () => {
    const url = new URL(new PaymobClient(settings()).checkoutUrl('cs_1'));
    expect(url.origin).toBe('https://eg.checkout.paymob.test');
    expect(url.searchParams.get('publicKey')).toBe('egy_pk_test_public');
    expect(url.searchParams.get('clientSecret')).toBe('cs_1');
  });

  it('reports rejected credentials as a provider error, not a crash', async () => {
    globalThis.fetch = jest.fn().mockResolvedValue(
      new Response(JSON.stringify({ detail: 'Invalid token' }), {
        status: 401,
      }),
    ) as unknown as typeof fetch;

    await expect(
      new PaymobClient(settings()).createIntention(input),
    ).rejects.toMatchObject({
      status: 502,
      response: { code: 'PAYMENT_PROVIDER_REJECTED' },
    });
  });

  it('surfaces an unknown Integration ID as an actionable rejection', async () => {
    globalThis.fetch = jest.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          detail: 'Integration ID/Name does not exist in our system.',
        }),
        { status: 404 },
      ),
    ) as unknown as typeof fetch;

    await expect(
      new PaymobClient(settings()).createIntention(input),
    ).rejects.toMatchObject({
      status: 400,
      response: { code: 'PAYMENT_PROVIDER_REJECTED' },
    });
  });

  it('reports an unreachable provider as temporarily unavailable', async () => {
    globalThis.fetch = jest
      .fn()
      .mockRejectedValue(
        new Error('getaddrinfo ENOTFOUND accept.paymob.test'),
      ) as unknown as typeof fetch;

    await expect(
      new PaymobClient(settings()).createIntention(input),
    ).rejects.toMatchObject({
      status: 503,
      response: { code: 'PAYMENT_PROVIDER_UNAVAILABLE' },
    });
  });

  it('refuses to call Paymob when the keys are missing', async () => {
    const fetchMock = jest.fn();
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    await expect(
      new PaymobClient(
        settings({ PAYMOB_SECRET_KEY: '', PAYMOB_HMAC_SECRET: '' }),
      ).createIntention(input),
    ).rejects.toMatchObject({
      status: 503,
      response: { code: 'PAYMENT_PROVIDER_NOT_CONFIGURED' },
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

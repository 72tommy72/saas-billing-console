import { ConfigService } from '@nestjs/config';
import Stripe from 'stripe';
import type { EnvVars } from '../../config/env.validation';
import { StripeService } from './stripe.service';

const iter = <T>(items: T[]) =>
  (async function* () {
    yield* items;
  })();

function setup() {
  const svc = new StripeService(
    new ConfigService<EnvVars, true>({
      STRIPE_SECRET_KEY: 'sk_test_no_network',
      STRIPE_WEBHOOK_SECRET: 'whsec_no_network',
    }),
  );
  const sessions = { list: jest.fn(), expire: jest.fn(), create: jest.fn() };
  const subscriptions = { list: jest.fn(), retrieve: jest.fn() };
  // Test only: replace the SDK surface with local fixtures so no provider is called.
  Object.defineProperty(svc, 'client', {
    value: { checkout: { sessions }, subscriptions },
  });
  return { svc, sessions, subscriptions };
}

describe('Stripe checkout adapter', () => {
  it('does not swallow a failed expiry', async () => {
    const { svc, sessions } = setup();
    sessions.list.mockReturnValue(
      iter([{ id: 'cs_pending', mode: 'subscription', status: 'open' }]),
    );
    sessions.expire.mockRejectedValue(
      new Stripe.errors.StripeConnectionError({
        type: 'api_error',
        message: 'Fixture expiry is uncertain',
      }),
    );
    await expect(
      svc.expireOpenCheckoutSessions('cus_demo'),
    ).rejects.toMatchObject({ status: 503 });
  });
  it('blocks a complete checkout while Stripe cannot identify its subscription', async () => {
    const { svc, sessions, subscriptions } = setup();
    sessions.list.mockReturnValue(
      iter([
        {
          id: 'cs_previous',
          mode: 'subscription',
          status: 'complete',
          subscription: null,
        },
      ]),
    );
    subscriptions.list.mockReturnValue(iter([]));
    await expect(svc.checkoutPredecessor('cus_demo')).rejects.toMatchObject({
      status: 409,
      response: { code: 'CHECKOUT_IN_PROGRESS' },
    });
  });
  it('blocks an incomplete Stripe subscription even if the checkout-list result is empty', async () => {
    const { svc, sessions, subscriptions } = setup();
    sessions.list.mockReturnValue(iter([]));
    subscriptions.list.mockReturnValue(
      iter([{ id: 'sub_demo', status: 'incomplete' }]),
    );
    await expect(svc.checkoutPredecessor('cus_demo')).rejects.toMatchObject({
      status: 409,
      response: { code: 'SUBSCRIPTION_ALREADY_ACTIVE' },
    });
  });
  it('uses the prior session as a stable boundary after terminal confirmation', async () => {
    const { svc, sessions, subscriptions } = setup();
    sessions.list.mockImplementation(() =>
      iter([
        {
          id: 'cs_previous',
          mode: 'subscription',
          status: 'complete',
          subscription: 'sub_old',
        },
      ]),
    );
    subscriptions.list.mockImplementation(() =>
      iter([{ id: 'sub_old', status: 'canceled' }]),
    );
    subscriptions.retrieve.mockResolvedValue({
      id: 'sub_old',
      status: 'canceled',
    });
    expect(await svc.checkoutPredecessor('cus_demo')).toBe('cs_previous');
    sessions.create.mockResolvedValue({ id: 'cs_new' });
    const input: Stripe.Checkout.SessionCreateParams = {
      customer: 'cus_demo',
      mode: 'subscription',
    };
    await svc.createCheckoutSession(input, 'checkout-cus_demo-cs_previous');
    expect(sessions.create).toHaveBeenCalledWith(input, {
      idempotencyKey: 'checkout-cus_demo-cs_previous',
    });
  });
});

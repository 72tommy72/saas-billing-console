import { ConfigService } from '@nestjs/config';
import Stripe from 'stripe';
import {
  STRIPE_API_VERSION,
  StripeService,
} from '../../src/modules/stripe/stripe.service';
import { TEST_WEBHOOK_SECRET } from './constants';

const sdk = new Stripe('sk_test_e2e_not_a_real_key', {
  apiVersion: STRIPE_API_VERSION,
});

/**
 * StripeService with every network call replaced by a jest mock. Signature
 * verification (constructEvent) is the REAL implementation, so webhook tests
 * exercise the production verification code with a test secret.
 */
export class FakeStripeService extends StripeService {
  private priceCounter = 0;
  private sessionCounter = 0;
  /** Open Checkout sessions per customer, to model session expiry. */
  readonly openSessions = new Map<string, string[]>();

  constructor() {
    super({
      get: (key: string) =>
        key === 'STRIPE_WEBHOOK_SECRET'
          ? TEST_WEBHOOK_SECRET
          : 'sk_test_e2e_not_a_real_key',
    } as unknown as ConfigService<any, true>);
    this.reset();
  }

  /** Restores default mock behaviour between tests. */
  reset(): void {
    this.priceCounter = 0;
    this.sessionCounter = 0;
    this.openSessions.clear();
    this.createCustomer = jest.fn(async ({ companyId }) => ({
      id: `cus_${companyId.replace(/-/g, '').slice(0, 14)}`,
    })) as any;
    this.updateCustomer = jest.fn(async (id: string) => ({ id })) as any;
    this.createProductWithPrice = jest.fn(async ({ planId }) => ({
      productId: `prod_${planId.replace(/-/g, '').slice(0, 14)}`,
      priceId: `price_${planId.replace(/-/g, '').slice(0, 14)}_0`,
    }));
    this.replacePrice = jest.fn(
      async ({ planId }) =>
        `price_${planId.replace(/-/g, '').slice(0, 14)}_${++this.priceCounter}`,
    );
    this.updateProduct = jest.fn(async (id: string) => ({ id })) as any;
    this.createCheckoutSession = jest.fn(
      async (params: { customer?: string }) => {
        const id = `cs_test_e2e_${++this.sessionCounter}`;
        const customer = params.customer ?? 'none';
        this.openSessions.set(customer, [
          ...(this.openSessions.get(customer) ?? []),
          id,
        ]);
        return { id, url: `https://checkout.stripe.test/c/pay/${id}` };
      },
    ) as any;
    this.expireOpenCheckoutSessions = jest.fn(async (customer: string) => {
      const open = this.openSessions.get(customer) ?? [];
      this.openSessions.set(customer, []);
      return open;
    });
    this.retrieveCheckoutSession = jest.fn();
    this.checkoutPredecessor = jest.fn(
      async () => `previous_${this.sessionCounter}`,
    );
    this.createPortalSession = jest.fn(async () => ({
      url: 'https://billing.stripe.test/p/session/test',
    })) as any;
    this.retrieveSubscription = jest.fn(async () => {
      throw new Error('retrieveSubscription not mocked for this test');
    });
    this.updateSubscription = jest.fn(async () => {
      throw new Error('updateSubscription not mocked for this test');
    });
    this.cancelSubscriptionNow = jest.fn(async () => {
      throw new Error('cancelSubscriptionNow not mocked for this test');
    });
    this.retrieveInvoice = jest.fn(async () => {
      throw new Error('retrieveInvoice not mocked for this test');
    });
    this.listInvoiceLineItems = jest.fn(async () => []);
    this.listAllSubscriptions = jest.fn(async function* () {}) as any;
  }
}

/** Serialises an event and signs it exactly like Stripe does. */
export function signedWebhook(event: object): {
  payload: string;
  signature: string;
} {
  const payload = JSON.stringify(event);
  const signature = sdk.webhooks.generateTestHeaderString({
    payload,
    secret: TEST_WEBHOOK_SECRET,
  });
  return { payload, signature };
}

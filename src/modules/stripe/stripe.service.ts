import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  HttpException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { BillingInterval } from '@prisma/client';
import Stripe from 'stripe';
import type { EnvVars } from '../../config/env.validation';
import { toStripeInterval } from './stripe.mappers';

/** Pinned so the SDK types, our mappers and the webhook payloads all agree. */
export const STRIPE_API_VERSION = '2025-08-27.basil' as const;

export interface PriceInput {
  unitAmount: number;
  currency: string;
  interval: BillingInterval;
}

/**
 * The only place that talks to the Stripe SDK. Everything else depends on this
 * adapter, which keeps provider concerns out of domain services and makes the
 * integration replaceable with a fake in tests.
 */
@Injectable()
export class StripeService {
  private readonly logger = new Logger(StripeService.name);
  private readonly client: Stripe;
  private readonly webhookSecret: string;
  private readonly configured: boolean;

  constructor(config: ConfigService<EnvVars, true>) {
    const secretKey = config.get('STRIPE_SECRET_KEY', { infer: true });
    // A deployment on another provider (PAYMENT_PROVIDER=paymob) has no Stripe keys.
    // The SDK still needs a string to construct, so it gets a placeholder that can
    // never authenticate, and every call is refused before it reaches the network.
    this.configured = Boolean(secretKey);
    this.client = new Stripe(secretKey || 'sk_test_unconfigured', {
      apiVersion: STRIPE_API_VERSION,
      maxNetworkRetries: 2,
      timeout: 20_000,
      appInfo: { name: 'saas-billing-system' },
    });
    this.webhookSecret =
      config.get('STRIPE_WEBHOOK_SECRET', { infer: true }) ?? '';
  }

  /** Refuses to pretend a provider call happened when Stripe is not configured. */
  private assertConfigured(): void {
    if (!this.configured)
      throw new ServiceUnavailableException({
        code: 'PAYMENT_PROVIDER_NOT_CONFIGURED',
        message:
          'Stripe is not configured. Set STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET, or run with PAYMENT_PROVIDER=paymob.',
      });
  }

  /** Verifies the Stripe-Signature header and parses the event. Throws on failure. */
  constructEvent(rawBody: Buffer, signature: string): Stripe.Event {
    this.assertConfigured();
    return this.client.webhooks.constructEvent(
      rawBody,
      signature,
      this.webhookSecret,
    );
  }

  createCustomer(input: {
    companyId: string;
    name: string;
    email: string;
  }): Promise<Stripe.Customer> {
    return this.call('customers.create', () =>
      this.client.customers.create(
        {
          name: input.name,
          email: input.email,
          metadata: { companyId: input.companyId },
        },
        { idempotencyKey: `customer-create-${input.companyId}` },
      ),
    );
  }

  updateCustomer(
    customerId: string,
    input: { name?: string; email?: string },
  ): Promise<Stripe.Customer> {
    return this.call('customers.update', () =>
      this.client.customers.update(customerId, input),
    );
  }

  /** Creates the product and its first recurring price in one call. */
  async createProductWithPrice(input: {
    planId: string;
    name: string;
    description?: string | null;
    price: PriceInput;
  }): Promise<{ productId: string; priceId: string }> {
    const product = await this.call('products.create', () =>
      this.client.products.create(
        {
          name: input.name,
          ...(input.description ? { description: input.description } : {}),
          metadata: { planId: input.planId },
          default_price_data: {
            unit_amount: input.price.unitAmount,
            currency: input.price.currency,
            recurring: { interval: toStripeInterval(input.price.interval) },
          },
        },
        { idempotencyKey: `plan-create-${input.planId}` },
      ),
    );
    const priceId =
      typeof product.default_price === 'string'
        ? product.default_price
        : product.default_price?.id;
    if (!priceId) {
      throw new BadGatewayException({
        code: 'PAYMENT_PROVIDER_ERROR',
        message: 'Stripe did not return a default price for the product',
      });
    }
    return { productId: product.id, priceId };
  }

  /**
   * Stripe prices are immutable: a price change creates a new price, makes it the
   * product's default and archives the old one. Existing subscriptions keep paying
   * the old price until they are changed explicitly.
   */
  async replacePrice(input: {
    planId: string;
    productId: string;
    oldPriceId: string | null;
    price: PriceInput;
  }): Promise<string> {
    const price = await this.call('prices.create', () =>
      this.client.prices.create({
        product: input.productId,
        unit_amount: input.price.unitAmount,
        currency: input.price.currency,
        recurring: { interval: toStripeInterval(input.price.interval) },
        metadata: { planId: input.planId },
      }),
    );
    await this.call('products.update', () =>
      this.client.products.update(input.productId, { default_price: price.id }),
    );
    if (input.oldPriceId) {
      await this.call('prices.update', () =>
        this.client.prices.update(input.oldPriceId as string, {
          active: false,
        }),
      );
    }
    return price.id;
  }

  updateProduct(
    productId: string,
    input: { name?: string; description?: string | null; active?: boolean },
  ): Promise<Stripe.Product> {
    const params: Stripe.ProductUpdateParams = {};
    if (input.name !== undefined) params.name = input.name;
    if (input.description !== undefined)
      params.description = input.description ?? '';
    if (input.active !== undefined) params.active = input.active;
    return this.call('products.update', () =>
      this.client.products.update(productId, params),
    );
  }

  createCheckoutSession(
    params: Stripe.Checkout.SessionCreateParams,
    idempotencyKey: string,
  ): Promise<Stripe.Checkout.Session> {
    return this.call('checkout.sessions.create', () =>
      this.client.checkout.sessions.create(params, { idempotencyKey }),
    );
  }

  retrieveCheckoutSession(id: string): Promise<Stripe.Checkout.Session> {
    return this.call('checkout.sessions.retrieve', async () => {
      try {
        return await this.client.checkout.sessions.retrieve(id);
      } catch (error) {
        if (
          error instanceof Stripe.errors.StripeInvalidRequestError &&
          error.code === 'resource_missing'
        ) {
          throw new NotFoundException({
            code: 'CHECKOUT_NOT_FOUND',
            message: 'Checkout not found',
          });
        }
        throw error;
      }
    });
  }

  /** Expire prior payment links. Any uncertain expiry must stop replacement. */
  async expireOpenCheckoutSessions(customerId: string): Promise<string[]> {
    return this.call('checkout.sessions.expire', async () => {
      const open: Stripe.Checkout.Session[] = [];
      for await (const session of this.client.checkout.sessions.list({
        customer: customerId,
        status: 'open',
        limit: 100,
      })) {
        if (session.mode === 'subscription') open.push(session);
      }
      for (const session of open)
        await this.client.checkout.sessions.expire(session.id);
      return open.map((session) => session.id);
    });
  }

  /** Read Stripe after expiry, since a completed checkout can be ahead of our webhook. */
  async checkoutPredecessor(customerId: string): Promise<string> {
    const latest = await this.latestSubscriptionCheckout(customerId);
    if (latest?.status === 'open') {
      throw new ConflictException({
        code: 'CHECKOUT_IN_PROGRESS',
        message: 'A previous checkout is still open. Try again.',
      });
    }
    const blocking = await this.call('subscriptions.list', async () => {
      for await (const sub of this.client.subscriptions.list({
        customer: customerId,
        status: 'all',
        limit: 100,
      })) {
        if (sub.status !== 'canceled' && sub.status !== 'incomplete_expired')
          return true;
      }
      return false;
    });
    if (blocking) {
      throw new ConflictException({
        code: 'SUBSCRIPTION_ALREADY_ACTIVE',
        message:
          'Stripe already has a subscription or pending payment for this company.',
      });
    }
    // Subscriptions and Checkout Sessions are separate provider resources. A recent
    // completed session without a verifiable terminal subscription is ambiguous.
    const complete =
      latest?.status === 'complete'
        ? latest
        : await this.latestSubscriptionCheckout(customerId, 'complete');
    if (complete) {
      const id =
        typeof complete.subscription === 'string'
          ? complete.subscription
          : complete.subscription?.id;
      if (!id)
        throw new ConflictException({
          code: 'CHECKOUT_IN_PROGRESS',
          message: 'Stripe is still confirming a previous checkout.',
        });
      const prior = await this.retrieveSubscription(id);
      if (
        prior.status !== 'canceled' &&
        prior.status !== 'incomplete_expired'
      ) {
        throw new ConflictException({
          code: 'SUBSCRIPTION_ALREADY_ACTIVE',
          message:
            'Stripe already has a subscription or pending payment for this company.',
        });
      }
    }
    return latest?.id ?? 'first';
  }

  private latestSubscriptionCheckout(customerId: string, status?: 'complete') {
    return this.call('checkout.sessions.list', async () => {
      for await (const session of this.client.checkout.sessions.list({
        customer: customerId,
        limit: 100,
        ...(status ? { status } : {}),
      })) {
        if (session.mode === 'subscription') return session;
      }
      return null;
    });
  }

  createPortalSession(
    customerId: string,
    returnUrl: string,
  ): Promise<Stripe.BillingPortal.Session> {
    return this.call('billingPortal.sessions.create', () =>
      this.client.billingPortal.sessions.create({
        customer: customerId,
        return_url: returnUrl,
      }),
    );
  }

  retrieveSubscription(id: string): Promise<Stripe.Subscription> {
    return this.call('subscriptions.retrieve', () =>
      this.client.subscriptions.retrieve(id),
    );
  }

  updateSubscription(
    id: string,
    params: Stripe.SubscriptionUpdateParams,
  ): Promise<Stripe.Subscription> {
    return this.call('subscriptions.update', () =>
      this.client.subscriptions.update(id, params),
    );
  }

  cancelSubscriptionNow(id: string): Promise<Stripe.Subscription> {
    return this.call('subscriptions.cancel', () =>
      this.client.subscriptions.cancel(id),
    );
  }

  /** Iterates every subscription in the account (auto-pagination), newest first. */
  async *listAllSubscriptions(): AsyncGenerator<Stripe.Subscription> {
    this.assertConfigured();
    try {
      for await (const sub of this.client.subscriptions.list({
        status: 'all',
        limit: 100,
      })) {
        yield sub;
      }
    } catch (error) {
      throw this.translate('subscriptions.list', error);
    }
  }

  retrieveInvoice(id: string): Promise<Stripe.Invoice> {
    return this.call('invoices.retrieve', () =>
      this.client.invoices.retrieve(id),
    );
  }

  async listInvoiceLineItems(
    invoiceId: string,
  ): Promise<Stripe.InvoiceLineItem[]> {
    this.assertConfigured();
    const lines: Stripe.InvoiceLineItem[] = [];
    try {
      for await (const line of this.client.invoices.listLineItems(invoiceId, {
        limit: 100,
      })) {
        lines.push(line);
      }
    } catch (error) {
      throw this.translate('invoices.listLineItems', error);
    }
    return lines;
  }

  private async call<T>(operation: string, fn: () => Promise<T>): Promise<T> {
    this.assertConfigured();
    try {
      return await fn();
    } catch (error) {
      throw this.translate(operation, error);
    }
  }

  /** Maps Stripe SDK errors onto HTTP errors without leaking provider internals. */
  private translate(operation: string, error: unknown): HttpException {
    if (error instanceof HttpException) return error;
    if (!(error instanceof Stripe.errors.StripeError)) {
      this.logger.error({ msg: 'stripe call failed', operation, error });
      return new BadGatewayException({
        code: 'PAYMENT_PROVIDER_ERROR',
        message: 'Payment provider request failed',
      });
    }
    this.logger.error({
      msg: 'stripe call failed',
      operation,
      type: error.type,
      code: error.code,
      stripeRequestId: error.requestId,
      statusCode: error.statusCode,
    });
    if (error instanceof Stripe.errors.StripeInvalidRequestError) {
      return new BadRequestException({
        code: 'PAYMENT_PROVIDER_REJECTED',
        message: error.message,
      });
    }
    if (
      error instanceof Stripe.errors.StripeConnectionError ||
      error instanceof Stripe.errors.StripeRateLimitError
    ) {
      return new ServiceUnavailableException({
        code: 'PAYMENT_PROVIDER_UNAVAILABLE',
        message: 'Payment provider is temporarily unavailable',
      });
    }
    return new BadGatewayException({
      code: 'PAYMENT_PROVIDER_ERROR',
      message: 'Payment provider request failed',
    });
  }
}

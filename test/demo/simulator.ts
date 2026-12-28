import {
  ConflictException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { EnvVars } from '../../src/config/env.validation';
import { BillingInterval } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import Stripe from 'stripe';
import { PrismaService } from '../../src/prisma/prisma.service';
import {
  STRIPE_API_VERSION,
  StripeService,
} from '../../src/modules/stripe/stripe.service';
import { toStripeInterval } from '../../src/modules/stripe/stripe.mappers';
import { WebhookService } from '../../src/modules/webhook/webhook.service';
import {
  invoicePayment,
  stripeEvent,
  stripeInvoice,
  stripeSubscription,
  unix,
} from '../utils/stripe-fixtures';
import { demoConsole } from './environment';

interface DemoSession {
  object: Stripe.Checkout.Session;
  params: Stripe.Checkout.SessionCreateParams;
  completed?: Promise<void>;
}
const makeId = (prefix: string) =>
  `${prefix}_demo_${randomUUID().replaceAll('-', '')}`;
export class DemoStripe extends StripeService {
  private readonly sessions = new Map<string, DemoSession>();
  private readonly keys = new Map<string, DemoSession>();
  private readonly subs = new Map<string, Stripe.Subscription>();
  private readonly invoices = new Map<string, Stripe.Invoice>();
  private readonly sdk = new Stripe('sk_test_local_simulator', {
    apiVersion: STRIPE_API_VERSION,
  });
  constructor(private readonly secret: string) {
    super({
      get: (key: string) =>
        key === 'STRIPE_WEBHOOK_SECRET' ? secret : 'sk_test_local_simulator',
    } as unknown as ConfigService<EnvVars, true>);
  }
  override async createCustomer({
    companyId,
  }: Parameters<StripeService['createCustomer']>[0]) {
    return {
      id: `cus_demo_${companyId.replaceAll('-', '')}`,
    } as Stripe.Customer;
  }
  override async updateCustomer(id: string) {
    return { id } as Stripe.Customer;
  }
  private unavailable(): never {
    throw new ServiceUnavailableException(
      'Plan administration is not available in the local billing simulator.',
    );
  }
  override async createProductWithPrice() {
    return this.unavailable();
  }
  override async replacePrice() {
    return this.unavailable();
  }
  override async updateProduct() {
    return this.unavailable();
  }
  override async createCheckoutSession(
    params: Stripe.Checkout.SessionCreateParams,
    key: string,
  ) {
    const previous = this.keys.get(key);
    if (previous) {
      if (JSON.stringify(previous.params) !== JSON.stringify(params))
        throw new ConflictException('Another checkout is pending. Try again.');
      return previous.object;
    }
    const id = makeId('cs');
    const object = {
      id,
      mode: 'subscription',
      status: 'open',
      subscription: null,
      customer: params.customer,
      client_reference_id: params.client_reference_id,
      metadata: params.metadata,
      url: `${demoConsole}/demo-stripe/checkout/${id}`,
    } as Stripe.Checkout.Session;
    const session = { object, params };
    this.sessions.set(id, session);
    this.keys.set(key, session);
    return object;
  }
  override async expireOpenCheckoutSessions(customer: string) {
    const ids: string[] = [];
    for (const [id, { object }] of this.sessions)
      if (object.customer === customer && object.status === 'open') {
        object.status = 'expired';
        ids.push(id);
      }
    return ids;
  }
  override async checkoutPredecessor(customer: string) {
    if (
      [...this.subs.values()].some(
        (sub) =>
          sub.customer === customer &&
          sub.status !== 'canceled' &&
          sub.status !== 'incomplete_expired',
      )
    )
      throw new ConflictException({
        code: 'SUBSCRIPTION_ALREADY_ACTIVE',
        message: 'This workspace already has a subscription.',
      });
    return (
      Array.from(this.sessions.entries())
        .reverse()
        .find(([, v]) => v.object.customer === customer)?.[0] ?? 'first'
    );
  }
  override async retrieveCheckoutSession(id: string) {
    const session = this.sessions.get(id);
    if (!session) throw new NotFoundException('Checkout not found.');
    return session.object;
  }
  override async createPortalSession() {
    return {
      url: `${demoConsole}/demo-stripe/portal`,
    } as Stripe.BillingPortal.Session;
  }
  override async retrieveSubscription(id: string) {
    const sub = this.subs.get(id);
    if (!sub) throw new NotFoundException('Simulated subscription not found.');
    return sub;
  }
  override async updateSubscription(
    id: string,
    params: Stripe.SubscriptionUpdateParams,
  ) {
    const before = await this.retrieveSubscription(id);
    const next = structuredClone(before);
    if (params.cancel_at_period_end !== undefined)
      next.cancel_at_period_end = params.cancel_at_period_end;
    const change = params.items?.[0];
    if (change?.price) {
      const plan = await this.prisma.plan.findUniqueOrThrow({
        where: { stripePriceId: change.price },
      });
      const item = next.items.data[0];
      item.price.id = change.price;
      item.price.product = plan.stripeProductId!;
      item.price.unit_amount = plan.unitAmount;
      item.price.currency = plan.currency;
      if (item.price.recurring)
        item.price.recurring.interval = toStripeInterval(plan.interval);
    }
    this.subs.set(id, next);
    return next;
  }
  override async cancelSubscriptionNow(id: string) {
    const sub = {
      ...(await this.retrieveSubscription(id)),
      status: 'canceled' as const,
      canceled_at: unix(new Date()),
      ended_at: unix(new Date()),
    };
    this.subs.set(id, sub);
    return sub;
  }
  override async retrieveInvoice(id: string) {
    const invoice = this.invoices.get(id);
    if (!invoice) throw new NotFoundException('Invoice not found.');
    return invoice;
  }
  override async listInvoiceLineItems(id: string) {
    return (await this.retrieveInvoice(id)).lines.data;
  }
  override async *listAllSubscriptions() {
    yield* this.subs.values();
  }
  private prisma!: PrismaService;
  private webhooks!: WebhookService;
  connect(prisma: PrismaService, webhooks: WebhookService) {
    this.prisma = prisma;
    this.webhooks = webhooks;
  }
  async hydrate() {
    const rows = await this.prisma.subscription.findMany({
      include: { plan: true },
    });
    for (const sub of rows) {
      if (!sub.plan.stripePriceId || !sub.plan.stripeProductId) continue;
      const item = stripeSubscription({
        id: sub.stripeSubscriptionId,
        customer: sub.stripeCustomerId,
        status: sub.status.toLowerCase() as Stripe.Subscription.Status,
        cancelAtPeriodEnd: sub.cancelAtPeriodEnd,
        priceId: sub.plan.stripePriceId,
        productId: sub.plan.stripeProductId,
        unitAmount: sub.unitAmount ?? sub.plan.unitAmount,
        currency: sub.currency ?? sub.plan.currency,
        interval: toStripeInterval(sub.interval ?? sub.plan.interval),
        periodStart: sub.currentPeriodStart ?? undefined,
        periodEnd: sub.currentPeriodEnd ?? undefined,
      });
      if (sub.startedAt) item.start_date = unix(sub.startedAt);
      item.trial_end = sub.trialEnd ? unix(sub.trialEnd) : null;
      item.trial_start = sub.trialStart ? unix(sub.trialStart) : null;
      this.subs.set(item.id, item);
    }
  }
  async send(type: string, object: object, eventId?: string) {
    const payload = JSON.stringify(stripeEvent(type, object, { id: eventId }));
    const signature = this.sdk.webhooks.generateTestHeaderString({
      payload,
      secret: this.secret,
    });
    await this.webhooks.receive(Buffer.from(payload), signature);
  }
  async complete(id: string, companyId: string) {
    const session = this.sessions.get(id);
    if (!session || session.object.client_reference_id !== companyId)
      throw new NotFoundException('Checkout not found.');
    if (session.object.status === 'expired')
      throw new ConflictException(
        'This checkout expired. Choose a plan to start again.',
      );
    if (!session.completed)
      session.completed = this.apply(session, companyId).catch(
        (err: unknown) => {
          session.completed = undefined;
          throw err;
        },
      );
    await session.completed;
    return { url: `${demoConsole}/billing/success?session_id=${id}` };
  }
  private async apply(s: DemoSession, companyId: string) {
    const priceId = s.params.line_items?.[0]?.price;
    const plan = await this.prisma.plan.findFirstOrThrow({
      where: { stripePriceId: priceId },
    });
    if (!plan.stripePriceId || !plan.stripeProductId)
      throw new ConflictException(
        'This plan is not connected to the simulator.',
      );
    if (s.object.status === 'expired')
      throw new ConflictException('This checkout expired.');
    const customer = s.params.customer!;
    const key = s.object.id.slice('cs_'.length);
    const now = new Date();
    const periodEnd = new Date(now);
    const annual = plan.interval === BillingInterval.YEAR;
    if (annual) periodEnd.setUTCFullYear(now.getUTCFullYear() + 1);
    else periodEnd.setUTCMonth(now.getUTCMonth() + 1);
    const sub = stripeSubscription({
      id: `sub_${key}`,
      customer,
      priceId: plan.stripePriceId,
      productId: plan.stripeProductId,
      unitAmount: plan.unitAmount,
      currency: plan.currency,
      interval: toStripeInterval(plan.interval),
      periodStart: now,
      periodEnd,
      metadata: { companyId, planId: plan.id },
    });
    this.subs.set(sub.id, sub);
    s.object.status = 'complete';
    s.object.subscription = sub.id;
    const invoice = this.makeInvoice({
      id: `in_${key}`,
      customer,
      subscription: sub.id,
      number: `INV-${key.slice(-8).toUpperCase()}`,
      total: plan.unitAmount,
      description: `${plan.name} subscription`,
      from: now,
      to: periodEnd,
    });
    await this.send(
      'checkout.session.completed',
      s.object,
      `evt_checkout_${key}`,
    );
    await this.send('invoice.paid', invoice, `evt_invoice_${key}`);
    const payment = invoicePayment({
      id: `inpay_${key}`,
      invoice: invoice.id!,
      paymentIntent: `pi_${key}`,
      amountPaid: plan.unitAmount,
    });
    payment.status_transitions.paid_at = unix(now);
    await this.send('invoice_payment.paid', payment, `evt_payment_${key}`);
  }
  makeInvoice(input: {
    id: string;
    customer: string;
    subscription: string;
    number: string;
    total: number;
    description: string;
    from: Date;
    to: Date;
    open?: boolean;
  }) {
    const invoice = stripeInvoice({
      id: input.id,
      customer: input.customer,
      subscription: input.subscription,
      status: input.open ? 'open' : 'paid',
      total: input.total,
      number: input.number,
      lines: [
        {
          id: `il_${input.id}`,
          amount: input.total,
          description: input.description,
        },
      ],
    });
    invoice.hosted_invoice_url = null;
    invoice.invoice_pdf = null;
    invoice.period_start = unix(input.from);
    invoice.period_end = unix(input.to);
    invoice.due_date = unix(input.to);
    invoice.lines.data[0].period = {
      start: invoice.period_start,
      end: invoice.period_end,
    };
    if (invoice.status_transitions.paid_at)
      invoice.status_transitions.paid_at = unix(input.from);
    this.invoices.set(input.id, invoice);
    return invoice;
  }
}

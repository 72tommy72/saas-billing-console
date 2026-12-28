import type Stripe from 'stripe';

/** Minimal Stripe objects in the 2025-08-27.basil shape (only fields the app reads). */

let seq = 0;
const nextId = (prefix: string) =>
  `${prefix}_e2e${Date.now().toString(36)}${(++seq).toString(36)}`;
export const unix = (date: Date) => Math.floor(date.getTime() / 1000);

export interface SubscriptionFixture {
  id?: string;
  customer: string;
  status?: Stripe.Subscription.Status;
  priceId: string;
  productId: string;
  unitAmount?: number;
  currency?: string;
  interval?: Stripe.Price.Recurring.Interval;
  periodStart?: Date;
  periodEnd?: Date;
  cancelAtPeriodEnd?: boolean;
  metadata?: Record<string, string>;
  itemId?: string;
}

export function stripeSubscription(
  f: SubscriptionFixture,
): Stripe.Subscription {
  const start = f.periodStart ?? new Date('2026-09-01T00:00:00Z');
  const end = f.periodEnd ?? new Date('2026-10-01T00:00:00Z');
  return {
    id: f.id ?? nextId('sub'),
    object: 'subscription',
    customer: f.customer,
    status: f.status ?? 'active',
    cancel_at_period_end: f.cancelAtPeriodEnd ?? false,
    canceled_at: f.status === 'canceled' ? unix(end) : null,
    ended_at: f.status === 'canceled' ? unix(end) : null,
    start_date: unix(start),
    trial_start: null,
    trial_end: null,
    metadata: f.metadata ?? {},
    items: {
      object: 'list',
      has_more: false,
      url: '/v1/subscription_items',
      data: [
        {
          id: f.itemId ?? nextId('si'),
          object: 'subscription_item',
          current_period_start: unix(start),
          current_period_end: unix(end),
          price: {
            id: f.priceId,
            object: 'price',
            product: f.productId,
            unit_amount: f.unitAmount ?? 2900,
            currency: f.currency ?? 'usd',
            recurring: { interval: f.interval ?? 'month', interval_count: 1 },
          },
        },
      ],
    },
  } as unknown as Stripe.Subscription;
}

export interface InvoiceFixture {
  id?: string;
  customer: string;
  subscription?: string | null;
  status?: Stripe.Invoice.Status;
  total?: number;
  amountPaid?: number;
  currency?: string;
  number?: string;
  lines?: { id?: string; amount: number; description?: string }[];
  hasMoreLines?: boolean;
}

export function stripeInvoice(f: InvoiceFixture): Stripe.Invoice {
  const status = f.status ?? 'paid';
  const total = f.total ?? 2900;
  const paid = f.amountPaid ?? (status === 'paid' ? total : 0);
  return {
    id: f.id ?? nextId('in'),
    object: 'invoice',
    customer: f.customer,
    status,
    number: f.number ?? 'INV-0001',
    currency: f.currency ?? 'usd',
    subtotal: total,
    total,
    amount_due: total,
    amount_paid: paid,
    amount_remaining: total - paid,
    hosted_invoice_url: 'https://invoice.stripe.test/i/1',
    invoice_pdf: 'https://invoice.stripe.test/i/1/pdf',
    period_start: unix(new Date('2026-09-01T00:00:00Z')),
    period_end: unix(new Date('2026-10-01T00:00:00Z')),
    due_date: null,
    attempt_count: status === 'paid' ? 1 : 0,
    next_payment_attempt: null,
    status_transitions: {
      paid_at:
        status === 'paid' ? unix(new Date('2026-09-01T00:05:00Z')) : null,
    },
    parent: f.subscription
      ? {
          type: 'subscription_details',
          subscription_details: { subscription: f.subscription, metadata: {} },
        }
      : null,
    lines: {
      object: 'list',
      has_more: f.hasMoreLines ?? false,
      url: '/v1/invoices/lines',
      data: (
        f.lines ?? [
          { amount: total, description: '1 × Plan (at $29.00 / month)' },
        ]
      ).map((l) => ({
        id: l.id ?? nextId('il'),
        object: 'line_item',
        amount: l.amount,
        currency: f.currency ?? 'usd',
        description: l.description ?? 'Line',
        quantity: 1,
        period: {
          start: unix(new Date('2026-09-01T00:00:00Z')),
          end: unix(new Date('2026-10-01T00:00:00Z')),
        },
        pricing: {
          type: 'price_details',
          price_details: { price: 'price_x', product: 'prod_x' },
        },
      })),
    },
  } as unknown as Stripe.Invoice;
}

export function invoicePayment(f: {
  id?: string;
  invoice: string;
  paymentIntent: string;
  amountPaid: number;
  currency?: string;
  charge?: string;
}): Stripe.InvoicePayment {
  return {
    id: f.id ?? nextId('inpay'),
    object: 'invoice_payment',
    invoice: f.invoice,
    amount_paid: f.amountPaid,
    amount_requested: f.amountPaid,
    currency: f.currency ?? 'usd',
    is_default: true,
    status: 'paid',
    payment: {
      type: 'payment_intent',
      payment_intent: f.paymentIntent,
      charge: f.charge,
    },
    status_transitions: {
      paid_at: unix(new Date('2026-09-01T00:05:00Z')),
      canceled_at: null,
    },
  } as unknown as Stripe.InvoicePayment;
}

export function paymentIntent(f: {
  id?: string;
  customer: string;
  amount: number;
  currency?: string;
  errorMessage?: string;
}): Stripe.PaymentIntent {
  return {
    id: f.id ?? nextId('pi'),
    object: 'payment_intent',
    customer: f.customer,
    amount: f.amount,
    currency: f.currency ?? 'usd',
    last_payment_error: {
      message: f.errorMessage ?? 'Your card was declined.',
      decline_code: 'generic_decline',
    },
  } as unknown as Stripe.PaymentIntent;
}

export function charge(f: {
  id?: string;
  paymentIntent: string;
  amount: number;
  amountRefunded: number;
  customer?: string | null;
}): Stripe.Charge {
  return {
    id: f.id ?? nextId('ch'),
    object: 'charge',
    customer: f.customer ?? null,
    payment_intent: f.paymentIntent,
    amount: f.amount,
    amount_refunded: f.amountRefunded,
    refunded: f.amountRefunded >= f.amount,
    currency: 'usd',
  } as unknown as Stripe.Charge;
}

export function checkoutSession(f: {
  customer: string;
  subscription: string | null;
  companyId: string;
  mode?: Stripe.Checkout.Session.Mode;
}): Stripe.Checkout.Session {
  return {
    id: nextId('cs'),
    object: 'checkout.session',
    mode: f.mode ?? 'subscription',
    customer: f.customer,
    subscription: f.subscription,
    client_reference_id: f.companyId,
    metadata: { companyId: f.companyId },
  } as unknown as Stripe.Checkout.Session;
}

export function stripeEvent(
  type: string,
  object: object,
  options: { id?: string; created?: Date } = {},
): Stripe.Event {
  return {
    id: options.id ?? nextId('evt'),
    object: 'event',
    type,
    api_version: '2025-08-27.basil',
    created: unix(options.created ?? new Date()),
    livemode: false,
    pending_webhooks: 1,
    request: { id: null, idempotency_key: null },
    data: { object },
  } as unknown as Stripe.Event;
}

import {
  BillingInterval,
  InvoiceStatus,
  SubscriptionStatus,
} from '@prisma/client';
import type Stripe from 'stripe';

/** Pure conversions between Stripe objects and local columns. No I/O here. */

export function toDate(seconds: number | null | undefined): Date | null {
  return typeof seconds === 'number' ? new Date(seconds * 1000) : null;
}

export function idOf(
  value: string | { id: string } | null | undefined,
): string | null {
  if (!value) return null;
  return typeof value === 'string' ? value : value.id;
}

const SUBSCRIPTION_STATUS: Record<
  Stripe.Subscription.Status,
  SubscriptionStatus
> = {
  incomplete: SubscriptionStatus.INCOMPLETE,
  incomplete_expired: SubscriptionStatus.INCOMPLETE_EXPIRED,
  trialing: SubscriptionStatus.TRIALING,
  active: SubscriptionStatus.ACTIVE,
  past_due: SubscriptionStatus.PAST_DUE,
  canceled: SubscriptionStatus.CANCELED,
  unpaid: SubscriptionStatus.UNPAID,
  paused: SubscriptionStatus.PAUSED,
};

export function mapSubscriptionStatus(
  status: Stripe.Subscription.Status,
): SubscriptionStatus {
  const mapped = SUBSCRIPTION_STATUS[status];
  if (!mapped) throw new Error(`Unknown Stripe subscription status: ${status}`);
  return mapped;
}

const INVOICE_STATUS: Record<Stripe.Invoice.Status, InvoiceStatus> = {
  draft: InvoiceStatus.DRAFT,
  open: InvoiceStatus.OPEN,
  paid: InvoiceStatus.PAID,
  uncollectible: InvoiceStatus.UNCOLLECTIBLE,
  void: InvoiceStatus.VOID,
};

export function mapInvoiceStatus(
  status: Stripe.Invoice.Status | null,
): InvoiceStatus {
  if (!status) return InvoiceStatus.DRAFT;
  const mapped = INVOICE_STATUS[status];
  if (!mapped) throw new Error(`Unknown Stripe invoice status: ${status}`);
  return mapped;
}

const INTERVAL_FROM_STRIPE: Record<
  Stripe.Price.Recurring.Interval,
  BillingInterval
> = {
  day: BillingInterval.DAY,
  week: BillingInterval.WEEK,
  month: BillingInterval.MONTH,
  year: BillingInterval.YEAR,
};

export function mapIntervalFromStripe(
  interval: Stripe.Price.Recurring.Interval | null | undefined,
): BillingInterval | null {
  return interval ? INTERVAL_FROM_STRIPE[interval] : null;
}

export function toStripeInterval(
  interval: BillingInterval,
): Stripe.Price.Recurring.Interval {
  return interval.toLowerCase() as Stripe.Price.Recurring.Interval;
}

/** True when an event is older than the newest one already applied to a row. */
export function isStaleEvent(
  lastEventAt: Date | null | undefined,
  eventCreatedAt: Date | null | undefined,
): boolean {
  return !!lastEventAt && !!eventCreatedAt && eventCreatedAt < lastEventAt;
}

/**
 * Stripe invoices only move forward: draft -> open -> (uncollectible) -> paid | void.
 * Returns true when applying `to` over `from` would move an invoice backwards.
 */
const INVOICE_STAGE: Record<InvoiceStatus, number> = {
  [InvoiceStatus.DRAFT]: 0,
  [InvoiceStatus.OPEN]: 1,
  [InvoiceStatus.UNCOLLECTIBLE]: 2,
  [InvoiceStatus.PAID]: 3,
  [InvoiceStatus.VOID]: 3,
};

export function isInvoiceRegression(
  from: InvoiceStatus,
  to: InvoiceStatus,
): boolean {
  return from !== to && INVOICE_STAGE[to] <= INVOICE_STAGE[from];
}

export interface SubscriptionSnapshot {
  stripeSubscriptionId: string;
  stripeCustomerId: string;
  stripePriceId: string | null;
  stripeProductId: string | null;
  unitAmount: number | null;
  currency: string | null;
  interval: BillingInterval | null;
  status: SubscriptionStatus;
  cancelAtPeriodEnd: boolean;
  currentPeriodStart: Date | null;
  currentPeriodEnd: Date | null;
  trialStart: Date | null;
  trialEnd: Date | null;
  startedAt: Date | null;
  canceledAt: Date | null;
  endedAt: Date | null;
  metadataCompanyId: string | null;
  metadataPlanId: string | null;
}

export function subscriptionSnapshot(
  sub: Stripe.Subscription,
): SubscriptionSnapshot {
  // Since API version 2025-03-31.basil the billing period lives on the items.
  const item = sub.items?.data?.[0];
  const price = item?.price;
  const customerId = idOf(sub.customer);
  if (!customerId) throw new Error(`Subscription ${sub.id} has no customer`);
  return {
    stripeSubscriptionId: sub.id,
    stripeCustomerId: customerId,
    stripePriceId: price?.id ?? null,
    stripeProductId: idOf(price?.product as string | { id: string } | null),
    unitAmount: price?.unit_amount ?? null,
    currency: price?.currency ?? null,
    interval: mapIntervalFromStripe(price?.recurring?.interval),
    status: mapSubscriptionStatus(sub.status),
    cancelAtPeriodEnd: sub.cancel_at_period_end,
    currentPeriodStart: toDate(item?.current_period_start),
    currentPeriodEnd: toDate(item?.current_period_end),
    trialStart: toDate(sub.trial_start),
    trialEnd: toDate(sub.trial_end),
    startedAt: toDate(sub.start_date),
    canceledAt: toDate(sub.canceled_at),
    endedAt: toDate(sub.ended_at),
    metadataCompanyId: sub.metadata?.companyId ?? null,
    metadataPlanId: sub.metadata?.planId ?? null,
  };
}

export interface InvoiceSnapshot {
  stripeInvoiceId: string;
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
  number: string | null;
  status: InvoiceStatus;
  currency: string;
  subtotal: number;
  total: number;
  amountDue: number;
  amountPaid: number;
  amountRemaining: number;
  hostedInvoiceUrl: string | null;
  invoicePdfUrl: string | null;
  periodStart: Date | null;
  periodEnd: Date | null;
  dueDate: Date | null;
  paidAt: Date | null;
  attemptCount: number;
  nextPaymentAttempt: Date | null;
}

export function invoiceSnapshot(invoice: Stripe.Invoice): InvoiceSnapshot {
  if (!invoice.id) throw new Error('Invoice without id');
  return {
    stripeInvoiceId: invoice.id,
    stripeCustomerId: idOf(invoice.customer),
    stripeSubscriptionId: idOf(
      invoice.parent?.subscription_details?.subscription ?? null,
    ),
    number: invoice.number ?? null,
    status: mapInvoiceStatus(invoice.status),
    currency: invoice.currency,
    subtotal: invoice.subtotal,
    total: invoice.total,
    amountDue: invoice.amount_due,
    amountPaid: invoice.amount_paid,
    amountRemaining: invoice.amount_remaining,
    hostedInvoiceUrl: invoice.hosted_invoice_url ?? null,
    invoicePdfUrl: invoice.invoice_pdf ?? null,
    periodStart: toDate(invoice.period_start),
    periodEnd: toDate(invoice.period_end),
    dueDate: toDate(invoice.due_date),
    paidAt: toDate(invoice.status_transitions?.paid_at),
    attemptCount: invoice.attempt_count ?? 0,
    nextPaymentAttempt: toDate(invoice.next_payment_attempt),
  };
}

export interface LineItemSnapshot {
  stripeLineItemId: string;
  description: string | null;
  amount: number;
  currency: string;
  quantity: number | null;
  stripePriceId: string | null;
  periodStart: Date | null;
  periodEnd: Date | null;
}

export function lineItemSnapshot(
  line: Stripe.InvoiceLineItem,
): LineItemSnapshot {
  return {
    stripeLineItemId: line.id,
    description: line.description ?? null,
    amount: line.amount,
    currency: line.currency,
    quantity: line.quantity ?? null,
    stripePriceId: line.pricing?.price_details?.price ?? null,
    periodStart: toDate(line.period?.start),
    periodEnd: toDate(line.period?.end),
  };
}

/**
 * Monthly-normalised amount for MRR. Yearly prices count 1/12 per month,
 * weekly prices 52/12, daily prices 365/12.
 */
export function monthlyAmount(
  unitAmount: number,
  interval: BillingInterval,
): number {
  switch (interval) {
    case BillingInterval.DAY:
      return (unitAmount * 365) / 12;
    case BillingInterval.WEEK:
      return (unitAmount * 52) / 12;
    case BillingInterval.MONTH:
      return unitAmount;
    case BillingInterval.YEAR:
      return unitAmount / 12;
  }
}

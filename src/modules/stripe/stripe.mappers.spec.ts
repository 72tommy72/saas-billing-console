import {
  BillingInterval,
  InvoiceStatus,
  SubscriptionStatus,
} from '@prisma/client';
import type Stripe from 'stripe';
import {
  idOf,
  invoiceSnapshot,
  isInvoiceRegression,
  isStaleEvent,
  lineItemSnapshot,
  mapIntervalFromStripe,
  mapInvoiceStatus,
  mapSubscriptionStatus,
  monthlyAmount,
  subscriptionSnapshot,
  toDate,
  toStripeInterval,
} from './stripe.mappers';

describe('stripe.mappers', () => {
  it.each([
    ['DRAFT', 'OPEN', false],
    ['OPEN', 'PAID', false],
    ['OPEN', 'UNCOLLECTIBLE', false],
    ['UNCOLLECTIBLE', 'PAID', false],
    ['UNCOLLECTIBLE', 'VOID', false],
    ['OPEN', 'OPEN', false],
    ['PAID', 'OPEN', true],
    ['PAID', 'DRAFT', true],
    ['VOID', 'PAID', true],
    ['PAID', 'VOID', true],
    ['UNCOLLECTIBLE', 'OPEN', true],
  ])('invoice %s -> %s is a regression: %s', (from, to, expected) => {
    expect(
      isInvoiceRegression(from as InvoiceStatus, to as InvoiceStatus),
    ).toBe(expected);
  });

  it('converts unix seconds to dates and tolerates null', () => {
    expect(toDate(1_788_220_800)?.toISOString()).toBe(
      '2026-09-01T00:00:00.000Z',
    );
    expect(toDate(null)).toBeNull();
    expect(toDate(undefined)).toBeNull();
  });

  it('extracts ids from strings and expanded objects', () => {
    expect(idOf('cus_1')).toBe('cus_1');
    expect(idOf({ id: 'cus_2' })).toBe('cus_2');
    expect(idOf(null)).toBeNull();
  });

  it.each([
    ['incomplete', SubscriptionStatus.INCOMPLETE],
    ['incomplete_expired', SubscriptionStatus.INCOMPLETE_EXPIRED],
    ['trialing', SubscriptionStatus.TRIALING],
    ['active', SubscriptionStatus.ACTIVE],
    ['past_due', SubscriptionStatus.PAST_DUE],
    ['canceled', SubscriptionStatus.CANCELED],
    ['unpaid', SubscriptionStatus.UNPAID],
    ['paused', SubscriptionStatus.PAUSED],
  ])('maps subscription status %s', (stripe, local) => {
    expect(mapSubscriptionStatus(stripe as Stripe.Subscription.Status)).toBe(
      local,
    );
  });

  it('fails loudly on an unknown subscription status instead of guessing', () => {
    expect(() => mapSubscriptionStatus('mystery' as any)).toThrow(
      'Unknown Stripe subscription status',
    );
  });

  it('maps invoice statuses (null = draft)', () => {
    expect(mapInvoiceStatus('paid')).toBe(InvoiceStatus.PAID);
    expect(mapInvoiceStatus('uncollectible')).toBe(InvoiceStatus.UNCOLLECTIBLE);
    expect(mapInvoiceStatus(null)).toBe(InvoiceStatus.DRAFT);
  });

  it('maps billing intervals both ways', () => {
    expect(mapIntervalFromStripe('year')).toBe(BillingInterval.YEAR);
    expect(mapIntervalFromStripe(undefined)).toBeNull();
    expect(toStripeInterval(BillingInterval.WEEK)).toBe('week');
  });

  it('detects stale events only when strictly older than the watermark', () => {
    const t = new Date('2026-09-10T10:00:00Z');
    expect(isStaleEvent(t, new Date('2026-09-10T09:59:59Z'))).toBe(true);
    expect(isStaleEvent(t, t)).toBe(false);
    expect(isStaleEvent(null, t)).toBe(false);
    expect(isStaleEvent(t, undefined)).toBe(false);
  });

  it('reads the billing period from the subscription item (API 2025-03-31.basil+)', () => {
    const sub = {
      id: 'sub_1',
      customer: { id: 'cus_1' },
      status: 'trialing',
      cancel_at_period_end: true,
      canceled_at: null,
      ended_at: null,
      start_date: 1_788_220_800,
      trial_start: 1_788_220_800,
      trial_end: 1_789_430_400,
      metadata: { companyId: 'c1', planId: 'p1' },
      items: {
        data: [
          {
            current_period_start: 1_788_220_800,
            current_period_end: 1_790_812_800,
            price: {
              id: 'price_1',
              product: { id: 'prod_1' },
              unit_amount: 4900,
              currency: 'eur',
              recurring: { interval: 'month' },
            },
          },
        ],
      },
    } as unknown as Stripe.Subscription;

    expect(subscriptionSnapshot(sub)).toMatchObject({
      stripeSubscriptionId: 'sub_1',
      stripeCustomerId: 'cus_1',
      stripePriceId: 'price_1',
      stripeProductId: 'prod_1',
      unitAmount: 4900,
      currency: 'eur',
      interval: BillingInterval.MONTH,
      status: SubscriptionStatus.TRIALING,
      cancelAtPeriodEnd: true,
      metadataCompanyId: 'c1',
      metadataPlanId: 'p1',
    });
    expect(subscriptionSnapshot(sub).currentPeriodEnd?.toISOString()).toBe(
      '2026-10-01T00:00:00.000Z',
    );
  });

  it('reads the invoice subscription from invoice.parent (basil)', () => {
    const invoice = {
      id: 'in_1',
      customer: 'cus_1',
      status: 'open',
      number: null,
      currency: 'usd',
      subtotal: 100,
      total: 110,
      amount_due: 110,
      amount_paid: 0,
      amount_remaining: 110,
      period_start: 1_788_220_800,
      period_end: 1_790_812_800,
      due_date: null,
      attempt_count: 2,
      next_payment_attempt: 1_788_307_200,
      status_transitions: { paid_at: null },
      parent: { subscription_details: { subscription: 'sub_9' } },
    } as unknown as Stripe.Invoice;
    expect(invoiceSnapshot(invoice)).toMatchObject({
      stripeInvoiceId: 'in_1',
      stripeSubscriptionId: 'sub_9',
      status: InvoiceStatus.OPEN,
      amountRemaining: 110,
      attemptCount: 2,
      paidAt: null,
    });
  });

  it('reads a line item price from pricing.price_details', () => {
    const line = {
      id: 'il_1',
      description: 'Pro',
      amount: 2900,
      currency: 'usd',
      quantity: 1,
      period: { start: 1_788_220_800, end: 1_790_812_800 },
      pricing: { price_details: { price: 'price_1', product: 'prod_1' } },
    } as unknown as Stripe.InvoiceLineItem;
    expect(lineItemSnapshot(line)).toMatchObject({
      stripeLineItemId: 'il_1',
      stripePriceId: 'price_1',
      amount: 2900,
    });
  });

  it('normalises amounts to a monthly value for MRR', () => {
    expect(monthlyAmount(1200, BillingInterval.YEAR)).toBe(100);
    expect(monthlyAmount(1000, BillingInterval.MONTH)).toBe(1000);
    expect(monthlyAmount(1200, BillingInterval.WEEK)).toBe(5200);
    expect(monthlyAmount(12, BillingInterval.DAY)).toBe(365);
  });
});

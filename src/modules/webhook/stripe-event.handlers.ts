import { Injectable } from '@nestjs/common';
import { AuditActorType } from '@prisma/client';
import type Stripe from 'stripe';
import { lockStripeSubscription } from '../../common/locks';
import { PrismaService, PrismaTx } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { InvoiceSyncService } from '../billing/invoice-sync.service';
import { PaymentSyncService } from '../payment/payment-sync.service';
import { idOf } from '../stripe/stripe.mappers';
import { StripeService } from '../stripe/stripe.service';
import { SubscriptionSyncService } from '../subscription/subscription-sync.service';

/** Event types this service acts on. Configure exactly these on the Stripe endpoint. */
export const HANDLED_STRIPE_EVENTS = [
  'checkout.session.completed',
  'customer.subscription.created',
  'customer.subscription.updated',
  'customer.subscription.deleted',
  'customer.subscription.paused',
  'customer.subscription.resumed',
  'invoice.created',
  'invoice.finalized',
  'invoice.updated',
  'invoice.paid',
  'invoice.payment_failed',
  'invoice.voided',
  'invoice.marked_uncollectible',
  'invoice_payment.paid',
  'payment_intent.payment_failed',
  'charge.refunded',
] as const;

export interface HandlerResult {
  status: 'processed' | 'ignored';
  notes?: string;
}

/** Data fetched from Stripe before the database transaction opens. */
export interface PreparedData {
  invoice?: Stripe.Invoice;
  lines?: Stripe.InvoiceLineItem[];
}

const INVOICE_EVENTS = new Set<string>([
  'invoice.created',
  'invoice.finalized',
  'invoice.updated',
  'invoice.paid',
  'invoice.payment_failed',
  'invoice.voided',
  'invoice.marked_uncollectible',
]);

const SUBSCRIPTION_EVENTS = new Set<string>([
  'customer.subscription.created',
  'customer.subscription.updated',
  'customer.subscription.deleted',
  'customer.subscription.paused',
  'customer.subscription.resumed',
]);

/**
 * Routes a verified Stripe event to the sync service that owns the affected table.
 * Invoice reads are prepared up front. Subscription reads happen under the same
 * per-subscription lock as their writes, including first delivery.
 */
@Injectable()
export class StripeEventHandlers {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stripe: StripeService,
    private readonly subscriptions: SubscriptionSyncService,
    private readonly invoices: InvoiceSyncService,
    private readonly payments: PaymentSyncService,
    private readonly audit: AuditService,
  ) {}

  async prepare(event: Stripe.Event): Promise<PreparedData> {
    if (INVOICE_EVENTS.has(event.type)) {
      const invoice = event.data.object as Stripe.Invoice;
      return { lines: await this.allLines(invoice) };
    }

    if (event.type === 'invoice_payment.paid') {
      const stripeInvoiceId = idOf(
        event.data.object.invoice as string | { id: string },
      );
      if (!stripeInvoiceId) return {};
      const local = await this.prisma.invoice.findUnique({
        where: { stripeInvoiceId },
        select: { id: true },
      });
      if (local) return {};
      // The payment event arrived before the invoice event: fetch the invoice first.
      const invoice = await this.stripe.retrieveInvoice(stripeInvoiceId);
      return { invoice, lines: await this.allLines(invoice) };
    }

    return {};
  }

  async apply(
    event: Stripe.Event,
    prepared: PreparedData,
    tx: PrismaTx,
  ): Promise<HandlerResult> {
    const eventCreatedAt = new Date(event.created * 1000);

    if (event.type === 'checkout.session.completed') {
      const session = event.data.object;
      if (session.mode !== 'subscription') {
        return {
          status: 'ignored',
          notes: `checkout mode "${session.mode}" is not handled`,
        };
      }
      const id = idOf(session.subscription);
      if (!id)
        return {
          status: 'ignored',
          notes: 'checkout session has no subscription',
        };
      await lockStripeSubscription(tx, id);
      const current = await this.stripe.retrieveSubscription(id);
      await this.linkCustomerFromCheckout(session, tx);
      const result = await this.subscriptions.sync(current, {
        db: tx,
        eventCreatedAt,
        isLatest: true,
      });
      return { status: 'processed', notes: `subscription ${result.outcome}` };
    }

    if (SUBSCRIPTION_EVENTS.has(event.type)) {
      const { id } = event.data.object as Stripe.Subscription;
      await lockStripeSubscription(tx, id);
      const current = await this.stripe.retrieveSubscription(id);
      const result = await this.subscriptions.sync(current, {
        db: tx,
        eventCreatedAt,
        isLatest: true,
      });
      return {
        status: 'processed',
        notes:
          result.outcome === 'stale'
            ? 'stale event skipped'
            : `subscription ${result.outcome}`,
      };
    }

    if (INVOICE_EVENTS.has(event.type)) {
      const invoice = event.data.object as Stripe.Invoice;
      const result = await this.invoices.sync(invoice, prepared.lines ?? null, {
        db: tx,
        eventCreatedAt,
      });
      if (
        event.type === 'invoice.payment_failed' &&
        result.invoice &&
        result.outcome !== 'stale'
      ) {
        await this.audit.record(
          {
            companyId: result.invoice.companyId,
            actorType: AuditActorType.STRIPE,
            action: 'invoice.payment_failed',
            entityType: 'Invoice',
            entityId: result.invoice.id,
            metadata: {
              attemptCount: invoice.attempt_count,
              nextPaymentAttempt: invoice.next_payment_attempt,
              amountDue: invoice.amount_due,
            },
          },
          tx,
        );
      }
      return {
        status: 'processed',
        notes:
          result.outcome === 'stale'
            ? 'stale event skipped'
            : `invoice ${result.outcome}`,
      };
    }

    if (event.type === 'invoice_payment.paid') {
      if (prepared.invoice) {
        await this.invoices.sync(prepared.invoice, prepared.lines ?? null, {
          db: tx,
        });
      }
      const result = await this.payments.recordInvoicePayment(
        event.data.object,
        {
          db: tx,
          eventCreatedAt,
        },
      );
      return { status: 'processed', notes: `payment ${result.outcome}` };
    }

    if (event.type === 'payment_intent.payment_failed') {
      const result = await this.payments.recordFailedPaymentIntent(
        event.data.object,
        {
          db: tx,
          eventCreatedAt,
        },
      );
      return result.outcome === 'ignored'
        ? { status: 'ignored', notes: result.reason }
        : { status: 'processed', notes: `payment ${result.outcome}` };
    }

    if (event.type === 'charge.refunded') {
      const result = await this.payments.recordRefund(event.data.object, {
        db: tx,
        eventCreatedAt,
      });
      return result.outcome === 'ignored'
        ? { status: 'ignored', notes: result.reason }
        : { status: 'processed', notes: `payment ${result.outcome}` };
    }

    return { status: 'ignored', notes: `unhandled event type ${event.type}` };
  }

  private async allLines(
    invoice: Stripe.Invoice,
  ): Promise<Stripe.InvoiceLineItem[]> {
    if (!invoice.lines?.has_more || !invoice.id)
      return invoice.lines?.data ?? [];
    return this.stripe.listInvoiceLineItems(invoice.id);
  }

  /** Makes sure the company that started the checkout owns the Stripe customer. */
  private async linkCustomerFromCheckout(
    session: Stripe.Checkout.Session,
    tx: PrismaTx,
  ) {
    const customerId = idOf(session.customer as string | { id: string } | null);
    const companyId =
      session.client_reference_id ?? session.metadata?.companyId ?? null;
    if (!customerId || !companyId) return;
    await tx.company.updateMany({
      where: { id: companyId, stripeCustomerId: null },
      data: { stripeCustomerId: customerId },
    });
  }
}

import { Injectable } from '@nestjs/common';
import { AuditActorType, Payment, PaymentStatus } from '@prisma/client';
import type Stripe from 'stripe';
import { UnresolvableStripeObjectError } from '../../common/errors';
import type { Db } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { idOf, isStaleEvent, toDate } from '../stripe/stripe.mappers';

export type PaymentSyncOutcome =
  | 'created'
  | 'updated'
  | 'unchanged'
  | 'stale'
  | 'ignored';

export interface PaymentSyncResult {
  outcome: PaymentSyncOutcome;
  payment: Payment | null;
  reason?: string;
}

const FINAL_SUCCESS: PaymentStatus[] = [
  PaymentStatus.SUCCEEDED,
  PaymentStatus.REFUNDED,
  PaymentStatus.PARTIALLY_REFUNDED,
];

/**
 * Writes Payment rows. Payments are ONLY created from verified Stripe events; there is
 * no API to create them. Keyed by the PaymentIntent id, so retries of the same payment
 * (fail -> succeed) update one row and duplicate events cannot create a second one.
 * All state changes are monotonic: success is never downgraded to failure and the
 * refunded amount never decreases, so event order does not matter.
 */
@Injectable()
export class PaymentSyncService {
  constructor(private readonly audit: AuditService) {}

  /** `invoice_payment.paid`: a payment that settled (part of) an invoice. */
  async recordInvoicePayment(
    invoicePayment: Stripe.InvoicePayment,
    options: { db: Db; eventCreatedAt?: Date },
  ): Promise<PaymentSyncResult> {
    const { db, eventCreatedAt } = options;
    const stripeInvoiceId = idOf(
      invoicePayment.invoice as string | { id: string },
    );
    const invoice = stripeInvoiceId
      ? await db.invoice.findUnique({
          where: { stripeInvoiceId },
          select: { id: true, companyId: true },
        })
      : null;
    if (!invoice) {
      throw new UnresolvableStripeObjectError(
        `Invoice ${stripeInvoiceId ?? '(none)'} for invoice payment ${invoicePayment.id} is not synced`,
      );
    }

    const stripePaymentId =
      idOf(
        invoicePayment.payment?.payment_intent as
          | string
          | { id: string }
          | undefined,
      ) ?? invoicePayment.id;
    const existing = await lockPayment(db, stripePaymentId);
    if (isStaleEvent(existing?.lastEventAt, eventCreatedAt)) {
      return { outcome: 'stale', payment: existing };
    }
    if (
      existing &&
      FINAL_SUCCESS.includes(existing.status) &&
      existing.invoiceId === invoice.id
    ) {
      // Already recorded as paid (or refunded) for this invoice: nothing to do.
      return { outcome: 'unchanged', payment: existing };
    }

    const data = {
      companyId: invoice.companyId,
      invoiceId: invoice.id,
      amount: invoicePayment.amount_paid ?? invoicePayment.amount_requested,
      currency: invoicePayment.currency,
      status:
        existing && FINAL_SUCCESS.includes(existing.status)
          ? existing.status
          : PaymentStatus.SUCCEEDED,
      stripeChargeId:
        idOf(
          invoicePayment.payment?.charge as string | { id: string } | undefined,
        ) ??
        existing?.stripeChargeId ??
        null,
      failureMessage: null,
      paidAt: toDate(invoicePayment.status_transitions?.paid_at) ?? new Date(),
      lastEventAt: newest(existing?.lastEventAt, eventCreatedAt),
    };
    const payment = existing
      ? await db.payment.update({ where: { id: existing.id }, data })
      : await db.payment.create({ data: { ...data, stripePaymentId } });

    await this.audit.record(
      {
        companyId: invoice.companyId,
        actorType: AuditActorType.STRIPE,
        action: 'payment.succeeded',
        entityType: 'Payment',
        entityId: payment.id,
        metadata: {
          amount: payment.amount,
          currency: payment.currency,
          invoiceId: invoice.id,
        },
      },
      db,
    );
    return { outcome: existing ? 'updated' : 'created', payment };
  }

  /** `payment_intent.payment_failed`: a failed attempt (Stripe may retry it later). */
  async recordFailedPaymentIntent(
    intent: Stripe.PaymentIntent,
    options: { db: Db; eventCreatedAt?: Date },
  ): Promise<PaymentSyncResult> {
    const { db, eventCreatedAt } = options;
    const company = await companyForCustomer(
      db,
      idOf(intent.customer as string | { id: string } | null),
    );
    if (!company) {
      return {
        outcome: 'ignored',
        payment: null,
        reason: 'payment intent is not for a known customer',
      };
    }

    const existing = await lockPayment(db, intent.id);
    if (isStaleEvent(existing?.lastEventAt, eventCreatedAt)) {
      return { outcome: 'stale', payment: existing };
    }
    // A later success must never be downgraded by an older failure.
    if (existing && FINAL_SUCCESS.includes(existing.status)) {
      return { outcome: 'unchanged', payment: existing };
    }

    const data = {
      companyId: company.id,
      amount: intent.amount,
      currency: intent.currency,
      status: PaymentStatus.FAILED,
      failureMessage:
        intent.last_payment_error?.message?.slice(0, 500) ?? 'Payment failed',
      lastEventAt: newest(existing?.lastEventAt, eventCreatedAt),
    };
    const payment = existing
      ? await db.payment.update({ where: { id: existing.id }, data })
      : await db.payment.create({
          data: { ...data, stripePaymentId: intent.id },
        });

    await this.audit.record(
      {
        companyId: company.id,
        actorType: AuditActorType.STRIPE,
        action: 'payment.failed',
        entityType: 'Payment',
        entityId: payment.id,
        metadata: {
          amount: payment.amount,
          currency: payment.currency,
          declineCode: intent.last_payment_error?.decline_code ?? null,
        },
      },
      db,
    );
    return { outcome: existing ? 'updated' : 'created', payment };
  }

  /** `charge.refunded`: full or partial refund of a recorded payment. */
  async recordRefund(
    charge: Stripe.Charge,
    options: { db: Db; eventCreatedAt?: Date },
  ): Promise<PaymentSyncResult> {
    const { db, eventCreatedAt } = options;
    const intentId = idOf(
      charge.payment_intent as string | { id: string } | null,
    );
    const existing = intentId ? await lockPayment(db, intentId) : null;

    if (!existing) {
      const company = await companyForCustomer(
        db,
        idOf(charge.customer as string | { id: string } | null),
      );
      if (company) {
        // Our customer, but the payment event has not been applied yet (it may be
        // failing/retrying). Fail so Stripe redelivers the refund later instead of
        // losing it.
        throw new UnresolvableStripeObjectError(
          `Refund for payment ${intentId ?? '(none)'} arrived before the payment was recorded`,
        );
      }
      return {
        outcome: 'ignored',
        payment: null,
        reason: 'refund is for an unknown payment',
      };
    }

    // Refunds only accumulate, so the largest reported amount is the current truth.
    const amountRefunded = Math.max(
      existing.amountRefunded,
      charge.amount_refunded,
    );
    if (
      amountRefunded === existing.amountRefunded &&
      existing.amountRefunded > 0
    ) {
      return { outcome: 'unchanged', payment: existing };
    }
    const status =
      charge.refunded || amountRefunded >= existing.amount
        ? PaymentStatus.REFUNDED
        : PaymentStatus.PARTIALLY_REFUNDED;
    const payment = await db.payment.update({
      where: { id: existing.id },
      data: {
        amountRefunded,
        status,
        stripeChargeId: charge.id,
        lastEventAt: newest(existing.lastEventAt, eventCreatedAt),
      },
    });
    await this.audit.record(
      {
        companyId: existing.companyId,
        actorType: AuditActorType.STRIPE,
        action:
          status === PaymentStatus.REFUNDED
            ? 'payment.refunded'
            : 'payment.partially_refunded',
        entityType: 'Payment',
        entityId: payment.id,
        metadata: { amountRefunded, currency: charge.currency },
      },
      db,
    );
    return { outcome: 'updated', payment };
  }
}

/** Locks and returns the payment row (if any) for the rest of the transaction. */
async function lockPayment(
  db: Db,
  stripePaymentId: string,
): Promise<Payment | null> {
  const [locked] = await db.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "Payment"
    WHERE "stripePaymentId" = ${stripePaymentId}
    FOR UPDATE`;
  return locked ? db.payment.findUnique({ where: { id: locked.id } }) : null;
}

function companyForCustomer(db: Db, customerId: string | null) {
  return customerId
    ? db.company.findUnique({
        where: { stripeCustomerId: customerId },
        select: { id: true },
      })
    : Promise.resolve(null);
}

function newest(
  current: Date | null | undefined,
  candidate: Date | null | undefined,
): Date | null {
  if (!current) return candidate ?? null;
  if (!candidate) return current;
  return candidate > current ? candidate : current;
}

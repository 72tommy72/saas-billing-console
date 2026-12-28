import { Injectable } from '@nestjs/common';
import { AuditActorType, Invoice, InvoiceStatus } from '@prisma/client';
import type Stripe from 'stripe';
import { UnresolvableStripeObjectError } from '../../common/errors';
import type { Db } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import {
  invoiceSnapshot,
  isInvoiceRegression,
  isStaleEvent,
  lineItemSnapshot,
} from '../stripe/stripe.mappers';

export interface InvoiceSyncResult {
  outcome: 'created' | 'updated' | 'stale';
  invoice: Invoice | null;
}

/** Projects a Stripe invoice (and its line items) onto the local Invoice table. */
@Injectable()
export class InvoiceSyncService {
  constructor(private readonly audit: AuditService) {}

  async sync(
    stripeInvoice: Stripe.Invoice,
    lines: Stripe.InvoiceLineItem[] | null,
    options: { db: Db; eventCreatedAt?: Date },
  ): Promise<InvoiceSyncResult> {
    const { db, eventCreatedAt } = options;
    const snap = invoiceSnapshot(stripeInvoice);

    // Serialise concurrent syncs of the same invoice; the waiter re-reads the committed row.
    const [locked] = await db.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "Invoice"
      WHERE "stripeInvoiceId" = ${snap.stripeInvoiceId}
      FOR UPDATE`;
    const existing = locked
      ? await db.invoice.findUnique({ where: { id: locked.id } })
      : null;

    // Skip strictly older events, and never move an invoice backwards in its lifecycle
    // (events created in the same second can arrive in any order, e.g. paid -> finalized).
    if (
      isStaleEvent(existing?.lastEventAt, eventCreatedAt) ||
      (existing && isInvoiceRegression(existing.status, snap.status))
    ) {
      return { outcome: 'stale', invoice: existing };
    }

    const companyId =
      existing?.companyId ??
      (await this.resolveCompanyId(snap.stripeCustomerId, db));
    const localSubscription = snap.stripeSubscriptionId
      ? await db.subscription.findUnique({
          where: { stripeSubscriptionId: snap.stripeSubscriptionId },
          select: { id: true },
        })
      : null;

    const { stripeCustomerId: _customer, ...fields } = snap;
    const data = {
      ...fields,
      subscriptionId: localSubscription?.id ?? existing?.subscriptionId ?? null,
      lastEventAt:
        eventCreatedAt &&
        (!existing?.lastEventAt || eventCreatedAt > existing.lastEventAt)
          ? eventCreatedAt
          : (existing?.lastEventAt ?? null),
    };

    const invoice = existing
      ? await db.invoice.update({ where: { id: existing.id }, data })
      : await db.invoice.create({ data: { ...data, companyId } });

    if (lines) {
      await db.invoiceLineItem.deleteMany({ where: { invoiceId: invoice.id } });
      if (lines.length) {
        await db.invoiceLineItem.createMany({
          data: lines.map((line) => ({
            ...lineItemSnapshot(line),
            invoiceId: invoice.id,
          })),
        });
      }
    }

    const becameFinal =
      existing?.status !== invoice.status &&
      (
        [
          InvoiceStatus.PAID,
          InvoiceStatus.UNCOLLECTIBLE,
          InvoiceStatus.VOID,
        ] as InvoiceStatus[]
      ).includes(invoice.status);
    if (becameFinal) {
      await this.audit.record(
        {
          companyId,
          actorType: AuditActorType.STRIPE,
          action: `invoice.${invoice.status.toLowerCase()}`,
          entityType: 'Invoice',
          entityId: invoice.id,
          metadata: {
            stripeInvoiceId: invoice.stripeInvoiceId,
            number: invoice.number,
            total: invoice.total,
            currency: invoice.currency,
          },
        },
        db,
      );
    }
    return { outcome: existing ? 'updated' : 'created', invoice };
  }

  private async resolveCompanyId(
    customerId: string | null,
    db: Db,
  ): Promise<string> {
    if (customerId) {
      const company = await db.company.findUnique({
        where: { stripeCustomerId: customerId },
        select: { id: true },
      });
      if (company) return company.id;
    }
    throw new UnresolvableStripeObjectError(
      `No company for Stripe customer ${customerId ?? '(none)'}`,
    );
  }
}

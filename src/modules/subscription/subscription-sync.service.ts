import { Injectable, Logger } from '@nestjs/common';
import { AuditActorType, Subscription } from '@prisma/client';
import * as Sentry from '@sentry/nestjs';
import type Stripe from 'stripe';
import { ENTITLED_SUBSCRIPTION_STATUSES } from '../../common/constants';
import { UnresolvableStripeObjectError } from '../../common/errors';
import type { Db } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import {
  isStaleEvent,
  SubscriptionSnapshot,
  subscriptionSnapshot,
} from '../stripe/stripe.mappers';

export type SyncOutcome = 'created' | 'updated' | 'unchanged' | 'stale';

export interface SubscriptionSyncOptions {
  /** Must be a transaction client: the row is locked for the rest of the transaction. */
  db: Db;
  /** `created` of the Stripe event that triggered this sync, if any. */
  eventCreatedAt?: Date;
  /**
   * true when `stripeSub` was just fetched from the Stripe API (or returned by an API
   * call) rather than taken from an event payload. Latest state is always applied;
   * only raw event payloads are subject to the out-of-order check.
   */
  isLatest?: boolean;
  actor?: { type: AuditActorType; userId?: string };
}

export interface SubscriptionSyncResult {
  outcome: SyncOutcome;
  subscription: Subscription | null;
}

/**
 * Projects a Stripe subscription onto the local Subscription table. Stripe is the
 * source of truth; this is the only code path that writes subscription state.
 */
@Injectable()
export class SubscriptionSyncService {
  private readonly logger = new Logger(SubscriptionSyncService.name);

  constructor(private readonly audit: AuditService) {}

  async sync(
    stripeSub: Stripe.Subscription,
    options: SubscriptionSyncOptions,
  ): Promise<SubscriptionSyncResult> {
    const { db, eventCreatedAt } = options;
    const snap = subscriptionSnapshot(stripeSub);

    // Serialise concurrent syncs of the same subscription (parallel webhook deliveries,
    // API calls, reconciliation): the second waiter re-reads the committed row.
    const [locked] = await db.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "Subscription"
      WHERE "stripeSubscriptionId" = ${snap.stripeSubscriptionId}
      FOR UPDATE`;
    const existing = locked
      ? await db.subscription.findUnique({ where: { id: locked.id } })
      : null;

    if (
      !options.isLatest &&
      isStaleEvent(existing?.lastEventAt, eventCreatedAt)
    ) {
      return { outcome: 'stale', subscription: existing };
    }

    const companyId =
      existing?.companyId ?? (await this.resolveCompanyId(snap, db));
    const planId = await this.resolvePlanId(snap, db, existing?.planId);

    const data = {
      planId,
      stripeCustomerId: snap.stripeCustomerId,
      stripePriceId: snap.stripePriceId,
      unitAmount: snap.unitAmount,
      currency: snap.currency,
      interval: snap.interval,
      status: snap.status,
      cancelAtPeriodEnd: snap.cancelAtPeriodEnd,
      currentPeriodStart: snap.currentPeriodStart,
      currentPeriodEnd: snap.currentPeriodEnd,
      trialStart: snap.trialStart,
      trialEnd: snap.trialEnd,
      startedAt: snap.startedAt,
      canceledAt: snap.canceledAt,
      endedAt: snap.endedAt,
      // The watermark only ever moves forward.
      lastEventAt: latest(existing?.lastEventAt, eventCreatedAt),
    };

    const subscription = existing
      ? await db.subscription.update({ where: { id: existing.id }, data })
      : await db.subscription.create({
          data: {
            ...data,
            companyId,
            stripeSubscriptionId: snap.stripeSubscriptionId,
          },
        });

    // Invoices that arrived before their subscription get linked now.
    await db.invoice.updateMany({
      where: {
        stripeSubscriptionId: snap.stripeSubscriptionId,
        subscriptionId: null,
      },
      data: { subscriptionId: subscription.id },
    });

    const outcome: SyncOutcome = !existing
      ? 'created'
      : hasMeaningfulChange(existing, subscription)
        ? 'updated'
        : 'unchanged';

    if (outcome !== 'unchanged') {
      await this.audit.record(
        {
          companyId,
          actorType: options.actor?.type ?? AuditActorType.STRIPE,
          actorUserId: options.actor?.userId ?? null,
          action:
            outcome === 'created'
              ? 'subscription.created'
              : existing!.status !== subscription.status
                ? 'subscription.status_changed'
                : 'subscription.updated',
          entityType: 'Subscription',
          entityId: subscription.id,
          metadata: {
            stripeSubscriptionId: subscription.stripeSubscriptionId,
            status: subscription.status,
            ...(existing && existing.status !== subscription.status
              ? { previousStatus: existing.status }
              : {}),
            ...(existing && existing.planId !== subscription.planId
              ? { previousPlanId: existing.planId, planId: subscription.planId }
              : {}),
            cancelAtPeriodEnd: subscription.cancelAtPeriodEnd,
          },
        },
        db,
      );
      await this.flagDuplicateLiveSubscription(subscription, db);
    }
    return { outcome, subscription };
  }

  /**
   * A company should never pay for two live subscriptions (e.g. two Checkout sessions
   * completed in parallel). Checkout prevents it; this detects it if it happens anyway
   * and raises it loudly for an operator (no automatic refunds).
   */
  private async flagDuplicateLiveSubscription(
    subscription: Subscription,
    db: Db,
  ): Promise<void> {
    if (!ENTITLED_SUBSCRIPTION_STATUSES.includes(subscription.status)) return;
    const others = await db.subscription.findMany({
      where: {
        companyId: subscription.companyId,
        id: { not: subscription.id },
        status: { in: ENTITLED_SUBSCRIPTION_STATUSES },
      },
      select: { id: true, stripeSubscriptionId: true },
    });
    if (!others.length) return;

    const details = {
      companyId: subscription.companyId,
      stripeSubscriptionId: subscription.stripeSubscriptionId,
      otherStripeSubscriptionIds: others.map((o) => o.stripeSubscriptionId),
    };
    this.logger.error({
      msg: 'company has more than one live subscription',
      ...details,
    });
    Sentry.captureMessage('Duplicate live subscription detected', {
      level: 'error',
      extra: details,
    });
    await this.audit.record(
      {
        companyId: subscription.companyId,
        actorType: AuditActorType.SYSTEM,
        action: 'billing.duplicate_subscription_detected',
        entityType: 'Subscription',
        entityId: subscription.id,
        metadata: details,
      },
      db,
    );
  }

  /** Tenant = the company owning the Stripe customer (metadata is the fallback). */
  private async resolveCompanyId(
    snap: SubscriptionSnapshot,
    db: Db,
  ): Promise<string> {
    const byCustomer = await db.company.findUnique({
      where: { stripeCustomerId: snap.stripeCustomerId },
      select: { id: true },
    });
    if (byCustomer) return byCustomer.id;

    if (snap.metadataCompanyId) {
      const byMetadata = await db.company.findUnique({
        where: { id: snap.metadataCompanyId },
        select: { id: true, stripeCustomerId: true },
      });
      if (byMetadata) {
        if (!byMetadata.stripeCustomerId) {
          await db.company.update({
            where: { id: byMetadata.id },
            data: { stripeCustomerId: snap.stripeCustomerId },
          });
        }
        return byMetadata.id;
      }
    }
    throw new UnresolvableStripeObjectError(
      `No company for Stripe customer ${snap.stripeCustomerId} (subscription ${snap.stripeSubscriptionId})`,
    );
  }

  /** Plan = product mapping first (survives re-pricing), then price, then metadata. */
  private async resolvePlanId(
    snap: SubscriptionSnapshot,
    db: Db,
    currentPlanId?: string,
  ): Promise<string> {
    if (snap.stripeProductId) {
      const plan = await db.plan.findUnique({
        where: { stripeProductId: snap.stripeProductId },
        select: { id: true },
      });
      if (plan) return plan.id;
    }
    if (snap.stripePriceId) {
      const plan = await db.plan.findUnique({
        where: { stripePriceId: snap.stripePriceId },
        select: { id: true },
      });
      if (plan) return plan.id;
    }
    if (snap.metadataPlanId) {
      const plan = await db.plan.findUnique({
        where: { id: snap.metadataPlanId },
        select: { id: true },
      });
      if (plan) return plan.id;
    }
    if (currentPlanId) return currentPlanId;
    throw new UnresolvableStripeObjectError(
      `No plan for Stripe product ${snap.stripeProductId ?? '?'} / price ${snap.stripePriceId ?? '?'} (subscription ${snap.stripeSubscriptionId})`,
    );
  }
}

function latest(
  a: Date | null | undefined,
  b: Date | null | undefined,
): Date | null {
  if (!a) return b ?? null;
  if (!b) return a;
  return a > b ? a : b;
}

function hasMeaningfulChange(
  before: Subscription,
  after: Subscription,
): boolean {
  return (
    before.status !== after.status ||
    before.planId !== after.planId ||
    before.stripePriceId !== after.stripePriceId ||
    before.cancelAtPeriodEnd !== after.cancelAtPeriodEnd ||
    before.currentPeriodEnd?.getTime() !== after.currentPeriodEnd?.getTime() ||
    before.endedAt?.getTime() !== after.endedAt?.getTime()
  );
}

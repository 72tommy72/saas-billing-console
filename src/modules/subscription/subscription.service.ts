import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuditActorType, Prisma } from '@prisma/client';
import type Stripe from 'stripe';
import type { AuthUser } from '../../common/app-request';
import {
  LIVE_SUBSCRIPTION_STATUSES,
  MANAGEABLE_SUBSCRIPTION_STATUSES,
} from '../../common/constants';
import { lockStripeSubscription } from '../../common/locks';
import { Page, pageArgs, toPage } from '../../common/pagination';
import { Db, PrismaService } from '../../prisma/prisma.service';
import { StripeService } from '../stripe/stripe.service';
import { SubscriptionSyncService } from './subscription-sync.service';
import type {
  CancelSubscriptionInput,
  ChangePlanInput,
  ListSubscriptionsQuery,
} from './validation/subscription.schemas';

const subscriptionView = {
  id: true,
  companyId: true,
  status: true,
  cancelAtPeriodEnd: true,
  currentPeriodStart: true,
  currentPeriodEnd: true,
  trialStart: true,
  trialEnd: true,
  startedAt: true,
  canceledAt: true,
  endedAt: true,
  unitAmount: true,
  currency: true,
  interval: true,
  stripeSubscriptionId: true,
  createdAt: true,
  updatedAt: true,
  plan: {
    select: {
      id: true,
      name: true,
      unitAmount: true,
      currency: true,
      interval: true,
    },
  },
} satisfies Prisma.SubscriptionSelect;

export type SubscriptionView = Prisma.SubscriptionGetPayload<{
  select: typeof subscriptionView;
}>;

/**
 * Subscription reads and customer-initiated changes. Changes are made in Stripe first;
 * the returned Stripe object is then applied through the same sync path the webhooks
 * use, so the API response is immediately up to date and webhooks stay idempotent.
 */
@Injectable()
export class SubscriptionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stripe: StripeService,
    private readonly sync: SubscriptionSyncService,
  ) {}

  async current(actor: AuthUser): Promise<SubscriptionView> {
    const sub = await this.findCurrent(actor.companyId);
    if (!sub) {
      throw new NotFoundException({
        code: 'NO_ACTIVE_SUBSCRIPTION',
        message: 'The company has no active subscription',
      });
    }
    return sub;
  }

  async list(
    actor: AuthUser,
    query: ListSubscriptionsQuery,
  ): Promise<Page<SubscriptionView>> {
    const rows = await this.prisma.subscription.findMany({
      where: { companyId: actor.companyId },
      select: subscriptionView,
      ...pageArgs(query),
    });
    return toPage(rows, query.limit);
  }

  async cancel(
    actor: AuthUser,
    input: CancelSubscriptionInput,
  ): Promise<SubscriptionView> {
    return this.mutate(actor, async (sub) => {
      if (input.atPeriodEnd && sub.cancelAtPeriodEnd) return null;
      return input.atPeriodEnd
        ? this.stripe.updateSubscription(sub.stripeSubscriptionId, {
            cancel_at_period_end: true,
          })
        : this.stripe.cancelSubscriptionNow(sub.stripeSubscriptionId);
    });
  }

  async resume(actor: AuthUser): Promise<SubscriptionView> {
    return this.mutate(actor, async (sub) => {
      if (!sub.cancelAtPeriodEnd) {
        throw new ConflictException({
          code: 'SUBSCRIPTION_NOT_CANCELING',
          message: 'The subscription is not scheduled for cancellation',
        });
      }
      return this.stripe.updateSubscription(sub.stripeSubscriptionId, {
        cancel_at_period_end: false,
      });
    });
  }

  /** Upgrade/downgrade with Stripe proration. */
  async changePlan(
    actor: AuthUser,
    input: ChangePlanInput,
  ): Promise<SubscriptionView> {
    const plan = await this.prisma.plan.findFirst({
      where: { id: input.planId, isActive: true },
    });
    if (!plan) {
      throw new NotFoundException({
        code: 'PLAN_NOT_FOUND',
        message: 'Plan not found',
      });
    }
    if (!plan.stripePriceId) {
      throw new ConflictException({
        code: 'PLAN_NOT_PURCHASABLE',
        message: 'This plan is not available for purchase',
      });
    }
    const stripePriceId = plan.stripePriceId;
    return this.mutate(actor, async (sub) => {
      if (plan.id === sub.plan.id && plan.stripePriceId === sub.stripePriceId) {
        throw new ConflictException({
          code: 'ALREADY_ON_PLAN',
          message: 'The subscription is already on this plan',
        });
      }

      const stripeSub = await this.stripe.retrieveSubscription(
        sub.stripeSubscriptionId,
      );
      const item = stripeSub.items.data[0];
      if (!item) {
        throw new ConflictException({
          code: 'SUBSCRIPTION_HAS_NO_ITEMS',
          message: 'The subscription cannot be changed',
        });
      }
      return this.stripe.updateSubscription(sub.stripeSubscriptionId, {
        items: [{ id: item.id, price: stripePriceId }],
        proration_behavior: 'create_prorations',
        cancel_at_period_end: false,
        metadata: { ...stripeSub.metadata, planId: plan.id },
      });
    });
  }

  private async mutate(
    actor: AuthUser,
    mutate: (
      sub: SubscriptionView & { stripePriceId: string | null },
    ) => Promise<Stripe.Subscription | null>,
  ): Promise<SubscriptionView> {
    const initial = await this.requireManageable(actor.companyId);
    return this.prisma.$transaction(
      async (tx) => {
        await lockStripeSubscription(tx, initial.stripeSubscriptionId);
        const sub = await this.requireManageable(actor.companyId, tx);
        if (sub.id !== initial.id) {
          throw new ConflictException({
            code: 'SUBSCRIPTION_CHANGED',
            message: 'Subscription changed. Try again.',
          });
        }
        const current = await mutate(sub);
        if (current)
          await this.sync.sync(current, {
            db: tx,
            isLatest: true,
            actor: { type: AuditActorType.USER, userId: actor.id },
          });
        return tx.subscription.findUniqueOrThrow({
          where: { id: sub.id },
          select: subscriptionView,
        });
      },
      { timeout: 60_000 },
    );
  }

  private async requireManageable(companyId: string, db: Db = this.prisma) {
    const sub = await db.subscription.findFirst({
      where: { companyId, status: { in: MANAGEABLE_SUBSCRIPTION_STATUSES } },
      orderBy: { createdAt: 'desc' },
      select: { ...subscriptionView, stripePriceId: true },
    });
    if (!sub) {
      throw new NotFoundException({
        code: 'NO_ACTIVE_SUBSCRIPTION',
        message: 'The company has no active subscription',
      });
    }
    return sub;
  }

  findCurrent(companyId: string): Promise<SubscriptionView | null> {
    return this.prisma.subscription.findFirst({
      where: { companyId, status: { in: LIVE_SUBSCRIPTION_STATUSES } },
      orderBy: { createdAt: 'desc' },
      select: subscriptionView,
    });
  }
}

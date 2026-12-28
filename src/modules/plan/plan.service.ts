import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuditActorType, Plan, Prisma, Role } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import type { AuthUser } from '../../common/app-request';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { parseFeatures } from '../entitlements/entitlements.service';
import { PaymentProviderInfo } from '../payments/payment-provider.info';
import { StripeService } from '../stripe/stripe.service';
import type {
  CreatePlanInput,
  ListPlansQuery,
  UpdatePlanInput,
} from './validation/plan.schemas';

export interface PublicPlan {
  id: string;
  name: string;
  description: string | null;
  unitAmount: number;
  currency: string;
  interval: Plan['interval'];
  trialDays: number | null;
  features: Record<string, boolean | number | string>;
  isActive: boolean;
}

/**
 * The plan catalogue. The local table is the source of truth for plans. Under Stripe
 * every plan is mirrored to a Stripe product + recurring price so Checkout can sell it;
 * under Paymob the price is read straight from the plan row, so no mirror is created.
 */
@Injectable()
export class PlanService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stripe: StripeService,
    private readonly audit: AuditService,
    private readonly provider: PaymentProviderInfo,
  ) {}

  async list(
    query: ListPlansQuery,
    viewer?: AuthUser,
  ): Promise<PublicPlan[] | Plan[]> {
    const isSuperAdmin = viewer?.role === Role.SUPER_ADMIN;
    const plans = await this.prisma.plan.findMany({
      where: isSuperAdmin && query.includeInactive ? {} : { isActive: true },
      orderBy: [{ unitAmount: 'asc' }, { name: 'asc' }],
    });
    return isSuperAdmin ? plans : plans.map(toPublicPlan);
  }

  async get(id: string, viewer?: AuthUser): Promise<PublicPlan | Plan> {
    const isSuperAdmin = viewer?.role === Role.SUPER_ADMIN;
    const plan = await this.prisma.plan.findFirst({
      where: { id, ...(isSuperAdmin ? {} : { isActive: true }) },
    });
    if (!plan) throw planNotFound();
    return isSuperAdmin ? plan : toPublicPlan(plan);
  }

  async create(actor: AuthUser, input: CreatePlanInput): Promise<Plan> {
    await this.assertNameAvailable(input.name);
    // The id is generated up front so the Stripe call is idempotent per plan.
    const id = randomUUID();
    const mirror = this.provider.usesStripe
      ? await this.stripe.createProductWithPrice({
          planId: id,
          name: input.name,
          description: input.description,
          price: {
            unitAmount: input.unitAmount,
            currency: input.currency,
            interval: input.interval,
          },
        })
      : null;

    return this.prisma.$transaction(async (tx) => {
      const plan = await tx.plan.create({
        data: {
          id,
          name: input.name,
          description: input.description ?? null,
          unitAmount: input.unitAmount,
          currency: input.currency,
          interval: input.interval,
          trialDays: input.trialDays ?? null,
          features: input.features as Prisma.InputJsonObject,
          stripeProductId: mirror?.productId ?? null,
          stripePriceId: mirror?.priceId ?? null,
        },
      });
      await this.audit.record(
        {
          actorUserId: actor.id,
          actorType: AuditActorType.USER,
          action: 'plan.created',
          entityType: 'Plan',
          entityId: plan.id,
          metadata: {
            unitAmount: plan.unitAmount,
            currency: plan.currency,
            interval: plan.interval,
          },
        },
        tx,
      );
      return plan;
    });
  }

  async update(
    actor: AuthUser,
    id: string,
    input: UpdatePlanInput,
  ): Promise<Plan> {
    const plan = await this.prisma.plan.findUnique({ where: { id } });
    if (!plan) throw planNotFound();
    if (input.name && input.name !== plan.name)
      await this.assertNameAvailable(input.name);

    const priceChanged =
      (input.unitAmount !== undefined &&
        input.unitAmount !== plan.unitAmount) ||
      (input.currency !== undefined && input.currency !== plan.currency) ||
      (input.interval !== undefined && input.interval !== plan.interval);

    let stripePriceId = plan.stripePriceId;
    if (plan.stripeProductId && this.provider.usesStripe) {
      if (priceChanged) {
        stripePriceId = await this.stripe.replacePrice({
          planId: plan.id,
          productId: plan.stripeProductId,
          oldPriceId: plan.stripePriceId,
          price: {
            unitAmount: input.unitAmount ?? plan.unitAmount,
            currency: input.currency ?? plan.currency,
            interval: input.interval ?? plan.interval,
          },
        });
      }
      if (
        input.name !== undefined ||
        input.description !== undefined ||
        input.isActive !== undefined
      ) {
        await this.stripe.updateProduct(plan.stripeProductId, {
          name: input.name,
          description: input.description,
          active: input.isActive,
        });
      }
    }

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.plan.update({
        where: { id },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.description !== undefined
            ? { description: input.description }
            : {}),
          ...(input.unitAmount !== undefined
            ? { unitAmount: input.unitAmount }
            : {}),
          ...(input.currency !== undefined ? { currency: input.currency } : {}),
          ...(input.interval !== undefined ? { interval: input.interval } : {}),
          ...(input.trialDays !== undefined
            ? { trialDays: input.trialDays }
            : {}),
          ...(input.features !== undefined
            ? { features: input.features as Prisma.InputJsonObject }
            : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
          stripePriceId,
        },
      });
      await this.audit.record(
        {
          actorUserId: actor.id,
          actorType: AuditActorType.USER,
          action: priceChanged ? 'plan.repriced' : 'plan.updated',
          entityType: 'Plan',
          entityId: id,
          metadata: {
            fields: Object.keys(input),
            ...(priceChanged
              ? {
                  from: {
                    unitAmount: plan.unitAmount,
                    currency: plan.currency,
                    interval: plan.interval,
                  },
                  to: {
                    unitAmount: updated.unitAmount,
                    currency: updated.currency,
                    interval: updated.interval,
                  },
                }
              : {}),
          },
        },
        tx,
      );
      return updated;
    });
  }

  /** Plans are never hard-deleted (subscriptions and invoices reference them). */
  archive(actor: AuthUser, id: string): Promise<Plan> {
    return this.update(actor, id, { isActive: false });
  }

  private async assertNameAvailable(name: string) {
    const existing = await this.prisma.plan.findUnique({ where: { name } });
    if (existing) {
      throw new ConflictException({
        code: 'PLAN_NAME_TAKEN',
        message: `A plan named "${name}" already exists`,
      });
    }
  }
}

export function toPublicPlan(plan: Plan): PublicPlan {
  return {
    id: plan.id,
    name: plan.name,
    description: plan.description,
    unitAmount: plan.unitAmount,
    currency: plan.currency,
    interval: plan.interval,
    trialDays: plan.trialDays,
    features: parseFeatures(plan.features),
    isActive: plan.isActive,
  };
}

function planNotFound() {
  return new NotFoundException({
    code: 'PLAN_NOT_FOUND',
    message: 'Plan not found',
  });
}

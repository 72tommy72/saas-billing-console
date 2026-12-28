import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AuditActorType,
  Prisma,
  SubscriptionStatus,
  WebhookEventStatus,
} from '@prisma/client';
import { ConfigService } from '@nestjs/config';
import type { AuthUser } from '../../common/app-request';
import {
  ENTITLED_SUBSCRIPTION_STATUSES,
  LIVE_SUBSCRIPTION_STATUSES,
} from '../../common/constants';
import { pageArgs, toPage } from '../../common/pagination';
import type { EnvVars } from '../../config/env.validation';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { computeMrr } from './metrics';
import type {
  ListCompaniesQuery,
  ListWebhookEventsQuery,
} from './validation/admin.schemas';

const webhookListSelect = {
  id: true,
  stripeEventId: true,
  type: true,
  status: true,
  attempts: true,
  lastError: true,
  notes: true,
  eventCreatedAt: true,
  processedAt: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.WebhookEventSelect;

/** Platform-operator (SUPER_ADMIN) views across all tenants. */
@Injectable()
export class AdminService {
  private readonly staleLockMs: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    config: ConfigService<EnvVars, true>,
  ) {
    this.staleLockMs =
      config.get('WEBHOOK_STALE_LOCK_MINUTES', { infer: true }) * 60_000;
  }

  async listCompanies(query: ListCompaniesQuery) {
    const rows = await this.prisma.company.findMany({
      where: {
        ...(query.includeDeactivated ? {} : { deletedAt: null }),
        ...(query.search
          ? {
              OR: [
                { name: { contains: query.search, mode: 'insensitive' } },
                { email: { contains: query.search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      select: {
        id: true,
        name: true,
        email: true,
        deletedAt: true,
        createdAt: true,
        _count: { select: { users: true } },
        subscriptions: {
          where: { status: { in: LIVE_SUBSCRIPTION_STATUSES } },
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: {
            id: true,
            status: true,
            currentPeriodEnd: true,
            cancelAtPeriodEnd: true,
            plan: { select: { id: true, name: true } },
          },
        },
      },
      ...pageArgs(query),
    });
    const page = toPage(rows, query.limit);
    return {
      ...page,
      data: page.data.map(({ subscriptions, _count, ...company }) => ({
        ...company,
        userCount: _count.users,
        currentSubscription: subscriptions[0] ?? null,
      })),
    };
  }

  async setCompanyActive(actor: AuthUser, companyId: string, active: boolean) {
    if (!active && companyId === actor.companyId) {
      throw new ConflictException({
        code: 'CANNOT_DEACTIVATE_OWN_COMPANY',
        message: 'You cannot deactivate the platform company you belong to',
      });
    }
    const company = await this.prisma.company.findUnique({
      where: { id: companyId },
    });
    if (!company) {
      throw new NotFoundException({
        code: 'COMPANY_NOT_FOUND',
        message: 'Company not found',
      });
    }
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.company.update({
        where: { id: companyId },
        data: { deletedAt: active ? null : new Date() },
        select: { id: true, name: true, email: true, deletedAt: true },
      });
      if (!active) {
        // Sign every user of the company out (access tokens die with the company check).
        await tx.refreshToken.updateMany({
          where: { user: { companyId }, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }
      await this.audit.record(
        {
          companyId,
          actorUserId: actor.id,
          actorType: AuditActorType.USER,
          action: active ? 'company.reactivated' : 'company.deactivated',
          entityType: 'Company',
          entityId: companyId,
        },
        tx,
      );
      return updated;
    });
  }

  async metrics() {
    const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const staleBefore = new Date(Date.now() - this.staleLockMs);
    const [
      statusCounts,
      revenueGroups,
      companies,
      webhookFailures24h,
      webhooksFailedTotal,
      webhooksStuckPending,
      duplicateLive,
      lastReconciliation,
    ] = await Promise.all([
      this.prisma.subscription.groupBy({
        by: ['status'],
        _count: { _all: true },
      }),
      this.prisma.subscription.groupBy({
        by: ['currency', 'interval'],
        where: {
          status: {
            in: [SubscriptionStatus.ACTIVE, SubscriptionStatus.PAST_DUE],
          },
        },
        _sum: { unitAmount: true },
      }),
      this.prisma.company.count({ where: { deletedAt: null } }),
      this.prisma.webhookEvent.count({
        where: {
          status: WebhookEventStatus.FAILED,
          updatedAt: { gte: since24h },
        },
      }),
      this.prisma.webhookEvent.count({
        where: { status: WebhookEventStatus.FAILED },
      }),
      // PENDING past the lock window = a worker died mid-processing; retry from the console.
      this.prisma.webhookEvent.count({
        where: {
          status: WebhookEventStatus.PENDING,
          updatedAt: { lt: staleBefore },
        },
      }),
      this.prisma.subscription.groupBy({
        by: ['companyId'],
        where: { status: { in: ENTITLED_SUBSCRIPTION_STATUSES } },
        _count: { _all: true },
        having: { companyId: { _count: { gt: 1 } } },
      }),
      // Every run (API or nightly script) writes this audit row with its summary.
      this.prisma.auditLog.findFirst({
        where: { action: 'billing.reconciliation_run' },
        orderBy: { createdAt: 'desc' },
        select: { createdAt: true, actorType: true, metadata: true },
      }),
    ]);

    const subscriptionsByStatus = Object.fromEntries(
      Object.values(SubscriptionStatus).map((s) => [s, 0]),
    ) as Record<SubscriptionStatus, number>;
    for (const row of statusCounts)
      subscriptionsByStatus[row.status] = row._count._all;

    return {
      activeCompanies: companies,
      subscriptionsByStatus,
      mrr: computeMrr(
        revenueGroups.map((g) => ({
          currency: g.currency,
          interval: g.interval,
          unitAmountSum: g._sum.unitAmount ?? 0,
        })),
      ),
      webhooks: {
        failedTotal: webhooksFailedTotal,
        failedLast24h: webhookFailures24h,
        stuckPending: webhooksStuckPending,
      },
      lastReconciliation: lastReconciliation
        ? {
            at: lastReconciliation.createdAt.toISOString(),
            trigger:
              lastReconciliation.actorType === 'USER' ? 'manual' : 'scheduled',
            summary: lastReconciliation.metadata,
          }
        : null,
      companiesWithDuplicateSubscriptions: duplicateLive.map(
        (row) => row.companyId,
      ),
      generatedAt: new Date().toISOString(),
    };
  }

  async listWebhookEvents(query: ListWebhookEventsQuery) {
    const rows = await this.prisma.webhookEvent.findMany({
      where: {
        ...(query.status ? { status: query.status } : {}),
        ...(query.type ? { type: query.type } : {}),
      },
      select: webhookListSelect,
      ...pageArgs(query),
    });
    return toPage(rows, query.limit);
  }

  async getWebhookEvent(id: string) {
    const event = await this.prisma.webhookEvent.findUnique({ where: { id } });
    if (!event) {
      throw new NotFoundException({
        code: 'WEBHOOK_EVENT_NOT_FOUND',
        message: 'Webhook event not found',
      });
    }
    return event;
  }
}

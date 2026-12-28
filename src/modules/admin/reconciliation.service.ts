import { Injectable, Logger } from '@nestjs/common';
import { AuditActorType, SubscriptionStatus } from '@prisma/client';
import {
  errorMessage,
  UnresolvableStripeObjectError,
} from '../../common/errors';
import { lockStripeSubscription } from '../../common/locks';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { StripeService } from '../stripe/stripe.service';
import { SubscriptionSyncService } from '../subscription/subscription-sync.service';

export interface ReconciliationReport {
  startedAt: string;
  finishedAt: string;
  checked: number;
  created: number;
  updated: number;
  unchanged: number;
  skipped: { stripeSubscriptionId: string; reason: string }[];
  errors: { stripeSubscriptionId: string; error: string }[];
  /** Local non-final subscriptions that Stripe did not return. */
  missingInStripe: string[];
  truncated: boolean;
}

const MAX_LISTED = 100;

/**
 * Safety net for missed or permanently failed webhooks: walks every Stripe subscription
 * and applies it through the normal sync path, then reports local rows Stripe does not
 * know. Safe to run repeatedly (the sync is idempotent).
 */
@Injectable()
export class ReconciliationService {
  private readonly logger = new Logger(ReconciliationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly stripe: StripeService,
    private readonly sync: SubscriptionSyncService,
    private readonly audit: AuditService,
  ) {}

  async run(
    options: { maxSubscriptions?: number; actorUserId?: string } = {},
  ): Promise<ReconciliationReport> {
    const max = options.maxSubscriptions ?? 10_000;
    const startedAt = new Date();
    const report: ReconciliationReport = {
      startedAt: startedAt.toISOString(),
      finishedAt: '',
      checked: 0,
      created: 0,
      updated: 0,
      unchanged: 0,
      skipped: [],
      errors: [],
      missingInStripe: [],
      truncated: false,
    };
    const seen = new Set<string>();

    for await (const stripeSub of this.stripe.listAllSubscriptions()) {
      if (report.checked >= max) {
        report.truncated = true;
        break;
      }
      report.checked++;
      seen.add(stripeSub.id);
      try {
        const result = await this.prisma.$transaction(
          async (tx) => {
            await lockStripeSubscription(tx, stripeSub.id);
            const current = await this.stripe.retrieveSubscription(
              stripeSub.id,
            );
            return this.sync.sync(current, {
              db: tx,
              isLatest: true,
              actor: {
                type: AuditActorType.SYSTEM,
                userId: options.actorUserId,
              },
            });
          },
          { timeout: 45_000 },
        );
        if (result.outcome === 'created') report.created++;
        else if (result.outcome === 'updated') report.updated++;
        else report.unchanged++;
      } catch (error) {
        const entry = { stripeSubscriptionId: stripeSub.id };
        if (error instanceof UnresolvableStripeObjectError) {
          if (report.skipped.length < MAX_LISTED)
            report.skipped.push({ ...entry, reason: error.message });
        } else if (report.errors.length < MAX_LISTED) {
          report.errors.push({ ...entry, error: errorMessage(error) });
        }
      }
    }

    if (!report.truncated) {
      const locals = await this.prisma.subscription.findMany({
        where: {
          status: {
            notIn: [
              SubscriptionStatus.CANCELED,
              SubscriptionStatus.INCOMPLETE_EXPIRED,
            ],
          },
        },
        select: { stripeSubscriptionId: true },
      });
      report.missingInStripe = locals
        .map((s) => s.stripeSubscriptionId)
        .filter((id) => !seen.has(id))
        .slice(0, MAX_LISTED);
    }

    report.finishedAt = new Date().toISOString();
    this.logger.log({ msg: 'reconciliation finished', ...summary(report) });
    await this.audit.record({
      actorType: options.actorUserId
        ? AuditActorType.USER
        : AuditActorType.SYSTEM,
      actorUserId: options.actorUserId ?? null,
      action: 'billing.reconciliation_run',
      entityType: 'System',
      metadata: summary(report),
    });
    return report;
  }
}

function summary(report: ReconciliationReport) {
  return {
    checked: report.checked,
    created: report.created,
    updated: report.updated,
    unchanged: report.unchanged,
    skipped: report.skipped.length,
    errors: report.errors.length,
    missingInStripe: report.missingInStripe.length,
    truncated: report.truncated,
  };
}

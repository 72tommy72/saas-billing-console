import { ForbiddenException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InvitationStatus, SubscriptionStatus } from '@prisma/client';
import { ENTITLED_SUBSCRIPTION_STATUSES } from '../../common/constants';
import { lockCompanyRow } from '../../common/locks';
import type { EnvVars } from '../../config/env.validation';
import { Db, PrismaService } from '../../prisma/prisma.service';

export type FeatureValue = boolean | number | string;
export type Features = Record<string, FeatureValue>;

export interface Entitlements {
  hasActiveSubscription: boolean;
  subscriptionStatus: SubscriptionStatus | null;
  plan: { id: string; name: string } | null;
  features: Features;
  limits: { maxUsers: number | null };
  /** `pendingInvitations` (not expired) hold a seat until accepted, revoked or expired. */
  usage: { users: number; pendingInvitations: number };
}

/** A feature is enabled when its value is true, a positive number or a non-empty string. */
export function isFeatureEnabled(features: Features, key: string): boolean {
  const value = features[key];
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value > 0;
  if (typeof value === 'string') return value.length > 0;
  return false;
}

export function parseFeatures(raw: unknown): Features {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Features = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (
      typeof value === 'boolean' ||
      typeof value === 'number' ||
      typeof value === 'string'
    ) {
      out[key] = value;
    }
  }
  return out;
}

/**
 * What a company may do right now, derived from its current entitled subscription
 * (TRIALING, ACTIVE or PAST_DUE) and that plan's `features`. Without such a
 * subscription the company gets no features; seat limits then fall back to
 * DEFAULT_MAX_USERS (unlimited when unset).
 */
@Injectable()
export class EntitlementsService {
  private readonly defaultMaxUsers: number | null;

  constructor(
    private readonly prisma: PrismaService,
    config: ConfigService<EnvVars, true>,
  ) {
    this.defaultMaxUsers =
      config.get('DEFAULT_MAX_USERS', { infer: true }) ?? null;
  }

  async forCompany(
    companyId: string,
    db: Db = this.prisma,
  ): Promise<Entitlements> {
    const [subscription, users, pendingInvitations] = await Promise.all([
      db.subscription.findFirst({
        where: { companyId, status: { in: ENTITLED_SUBSCRIPTION_STATUSES } },
        orderBy: { createdAt: 'desc' },
        select: {
          status: true,
          plan: { select: { id: true, name: true, features: true } },
        },
      }),
      db.user.count({ where: { companyId } }),
      db.invitation.count({
        where: {
          companyId,
          status: InvitationStatus.PENDING,
          expiresAt: { gt: new Date() },
        },
      }),
    ]);

    const features = subscription
      ? parseFeatures(subscription.plan.features)
      : {};
    const maxUsers =
      typeof features.maxUsers === 'number'
        ? features.maxUsers
        : this.defaultMaxUsers;

    return {
      hasActiveSubscription: !!subscription,
      subscriptionStatus: subscription?.status ?? null,
      plan: subscription
        ? { id: subscription.plan.id, name: subscription.plan.name }
        : null,
      features,
      limits: { maxUsers },
      usage: { users, pendingInvitations },
    };
  }

  /**
   * Locks the company row (serialising every seat change for the company) and throws
   * PLAN_LIMIT_REACHED unless a seat is free.
   * - `reserve`: adding a user or inviting one; pending invitations count as taken.
   * - `occupy`: accepting an invitation; that invitation already held its seat, so only
   *   existing users count (first come, first served if the plan shrank meanwhile).
   */
  async assertSeatAvailable(
    companyId: string,
    db: Db,
    mode: 'reserve' | 'occupy',
  ): Promise<void> {
    await lockCompanyRow(db, companyId);
    const { limits, usage } = await this.forCompany(companyId, db);
    if (limits.maxUsers === null) return;
    const taken =
      mode === 'reserve' ? usage.users + usage.pendingInvitations : usage.users;
    if (taken >= limits.maxUsers) {
      throw new ForbiddenException({
        code: 'PLAN_LIMIT_REACHED',
        message: `Your plan allows up to ${limits.maxUsers} users`,
        details: {
          limit: 'maxUsers',
          max: limits.maxUsers,
          current: usage.users,
          pendingInvitations: usage.pendingInvitations,
        },
      });
    }
  }

  async hasFeature(companyId: string, key: string): Promise<boolean> {
    const entitlements = await this.forCompany(companyId);
    return isFeatureEnabled(entitlements.features, key);
  }
}

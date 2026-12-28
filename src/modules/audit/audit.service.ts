import { Injectable } from '@nestjs/common';
import * as Joi from 'joi';
import { AuditActorType, Prisma } from '@prisma/client';
import { Page, PageQuery, pageArgs, toPage } from '../../common/pagination';
import { currentRequestId } from '../../common/request-context';
import { Db, PrismaService } from '../../prisma/prisma.service';

export interface AuditEntry {
  companyId?: string | null;
  actorUserId?: string | null;
  actorType: AuditActorType;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: Prisma.InputJsonValue;
}

export interface AuditQuery extends PageQuery {
  companyId?: string;
  action?: string;
  entityType?: string;
  actorType?: AuditActorType;
  /** Inclusive lower bound on `createdAt`. */
  from?: Date;
  /** Exclusive upper bound on `createdAt` (for a whole day, pass the next day). */
  to?: Date;
}

/** Query keys shared by the company and platform audit endpoints. */
export const auditFilterKeys = {
  action: Joi.string().max(100),
  entityType: Joi.string().max(100),
  actorType: Joi.string()
    .uppercase()
    .valid(...Object.values(AuditActorType)),
  from: Joi.date().iso(),
  to: Joi.date().iso().greater(Joi.ref('from')),
};

/**
 * Append-only audit trail for security- and billing-relevant changes. Pass the
 * transaction client so the audit row commits (or rolls back) with the change.
 */
@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async record(entry: AuditEntry, db: Db = this.prisma): Promise<void> {
    await db.auditLog.create({
      data: {
        companyId: entry.companyId ?? null,
        actorUserId: entry.actorUserId ?? null,
        actorType: entry.actorType,
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId ?? null,
        metadata: entry.metadata ?? Prisma.JsonNull,
        requestId: currentRequestId() ?? null,
      },
    });
  }

  /**
   * Lists audit entries. With `tenantView`, actors who are not members of the queried
   * company (platform operators acting on the tenant) are shown anonymously.
   */
  async list(
    query: AuditQuery,
    options: { tenantView?: boolean } = {},
  ): Promise<Page<AuditLogView>> {
    const rows = await this.prisma.auditLog.findMany({
      where: {
        ...(query.companyId ? { companyId: query.companyId } : {}),
        ...(query.action ? { action: query.action } : {}),
        ...(query.entityType ? { entityType: query.entityType } : {}),
        ...(query.actorType ? { actorType: query.actorType } : {}),
        ...(query.from || query.to
          ? {
              createdAt: {
                ...(query.from ? { gte: query.from } : {}),
                ...(query.to ? { lt: query.to } : {}),
              },
            }
          : {}),
      },
      select: auditSelect,
      ...pageArgs(query),
    });
    const page = toPage(rows, query.limit);
    return {
      ...page,
      data: page.data.map(({ actor, ...entry }) => {
        const foreign =
          options.tenantView && actor && actor.companyId !== query.companyId;
        return foreign
          ? { ...entry, actorUserId: null, actor: PLATFORM_OPERATOR }
          : {
              ...entry,
              actor: actor
                ? { id: actor.id, email: actor.email, name: actor.name }
                : null,
            };
      }),
    };
  }
}

const PLATFORM_OPERATOR = { id: null, email: null, name: 'Platform operator' };

const auditSelect = {
  id: true,
  companyId: true,
  actorType: true,
  actorUserId: true,
  actor: { select: { id: true, email: true, name: true, companyId: true } },
  action: true,
  entityType: true,
  entityId: true,
  metadata: true,
  requestId: true,
  createdAt: true,
} satisfies Prisma.AuditLogSelect;

type AuditRow = Prisma.AuditLogGetPayload<{ select: typeof auditSelect }>;

export type AuditLogView = Omit<AuditRow, 'actor'> & {
  actor: {
    id: string | null;
    email: string | null;
    name: string | null;
  } | null;
};

import { AuditActorType, WebhookEventStatus } from '@prisma/client';
import * as Joi from 'joi';
import { PageQuery, paginationKeys } from '../../../common/pagination';
import { auditFilterKeys } from '../../audit/audit.service';

export interface ListCompaniesQuery extends PageQuery {
  search?: string;
  includeDeactivated: boolean;
}

export const listCompaniesQuerySchema = Joi.object<ListCompaniesQuery>({
  ...paginationKeys,
  search: Joi.string().trim().min(1).max(100),
  includeDeactivated: Joi.boolean().default(false),
});

export interface ListWebhookEventsQuery extends PageQuery {
  status?: WebhookEventStatus;
  type?: string;
}

export const listWebhookEventsQuerySchema = Joi.object<ListWebhookEventsQuery>({
  ...paginationKeys,
  status: Joi.string()
    .uppercase()
    .valid(...Object.values(WebhookEventStatus)),
  type: Joi.string().max(100),
});

export interface ListAuditLogsQuery extends PageQuery {
  companyId?: string;
  action?: string;
  entityType?: string;
  actorType?: AuditActorType;
  from?: Date;
  to?: Date;
}

export const listAuditLogsQuerySchema = Joi.object<ListAuditLogsQuery>({
  ...paginationKeys,
  ...auditFilterKeys,
  companyId: Joi.string().uuid(),
});

export interface ReconcileInput {
  maxSubscriptions: number;
}

export const reconcileSchema = Joi.object<ReconcileInput>({
  maxSubscriptions: Joi.number().integer().min(1).max(100_000).default(10_000),
});

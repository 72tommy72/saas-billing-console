import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import type { AuthUser } from '../../common/app-request';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequireRole } from '../../common/decorators/require-role.decorator';
import { JoiValidationPipe } from '../../common/pipes/joi-validation.pipe';
import { ApiJoiBody, ApiJoiQuery } from '../../common/swagger';
import { idParam } from '../../common/validation';
import { AuditService } from '../audit/audit.service';
import { WebhookService } from '../webhook/webhook.service';
import { AdminService } from './admin.service';
import { ReconciliationService } from './reconciliation.service';
import {
  ListAuditLogsQuery,
  listAuditLogsQuerySchema,
  ListCompaniesQuery,
  listCompaniesQuerySchema,
  ListWebhookEventsQuery,
  listWebhookEventsQuerySchema,
  ReconcileInput,
  reconcileSchema,
} from './validation/admin.schemas';

@ApiTags('Admin (platform)')
@ApiBearerAuth()
@RequireRole(Role.SUPER_ADMIN)
@Controller('admin')
export class AdminController {
  constructor(
    private readonly admin: AdminService,
    private readonly webhooks: WebhookService,
    private readonly reconciliation: ReconciliationService,
    private readonly audit: AuditService,
  ) {}

  @Get('metrics')
  @ApiOperation({
    summary: 'Subscriptions by status, MRR per currency, webhook health',
  })
  metrics() {
    return this.admin.metrics();
  }

  @Get('companies')
  @ApiOperation({ summary: 'All tenants with their current subscription' })
  @ApiJoiQuery(listCompaniesQuerySchema)
  companies(
    @Query(new JoiValidationPipe({ query: listCompaniesQuerySchema }))
    query: ListCompaniesQuery,
  ) {
    return this.admin.listCompanies(query);
  }

  @Post('companies/:id/deactivate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Soft-delete a tenant: blocks sign-in, keeps all billing history',
  })
  deactivate(
    @CurrentUser() actor: AuthUser,
    @Param(new JoiValidationPipe(idParam)) param: { id: string },
  ) {
    return this.admin.setCompanyActive(actor, param.id, false);
  }

  @Post('companies/:id/reactivate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reactivate a soft-deleted tenant' })
  reactivate(
    @CurrentUser() actor: AuthUser,
    @Param(new JoiValidationPipe(idParam)) param: { id: string },
  ) {
    return this.admin.setCompanyActive(actor, param.id, true);
  }

  @Get('webhook-events')
  @ApiOperation({
    summary: 'Stored Stripe webhook events (filter by status/type)',
  })
  @ApiJoiQuery(listWebhookEventsQuerySchema)
  webhookEvents(
    @Query(new JoiValidationPipe({ query: listWebhookEventsQuerySchema }))
    query: ListWebhookEventsQuery,
  ) {
    return this.admin.listWebhookEvents(query);
  }

  @Get('webhook-events/:id')
  @ApiOperation({ summary: 'One stored webhook event including its payload' })
  webhookEvent(@Param(new JoiValidationPipe(idParam)) param: { id: string }) {
    return this.admin.getWebhookEvent(param.id);
  }

  @Post('webhook-events/:id/retry')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Re-process a FAILED webhook event from its stored payload',
  })
  retryWebhookEvent(
    @Param(new JoiValidationPipe(idParam)) param: { id: string },
  ) {
    return this.webhooks.retry(param.id);
  }

  @Get('audit-logs')
  @ApiOperation({ summary: 'Platform-wide audit log' })
  @ApiJoiQuery(listAuditLogsQuerySchema)
  auditLogs(
    @Query(new JoiValidationPipe({ query: listAuditLogsQuerySchema }))
    query: ListAuditLogsQuery,
  ) {
    return this.audit.list(query);
  }

  @Post('reconciliation/run')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Re-sync every Stripe subscription and report differences',
  })
  @ApiJoiBody(reconcileSchema)
  reconcile(
    @CurrentUser() actor: AuthUser,
    @Body(new JoiValidationPipe({ body: reconcileSchema }))
    body: ReconcileInput,
  ) {
    return this.reconciliation.run({
      maxSubscriptions: body.maxSubscriptions,
      actorUserId: actor.id,
    });
  }
}

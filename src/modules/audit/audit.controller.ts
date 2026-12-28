import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import * as Joi from 'joi';
import type { AuthUser } from '../../common/app-request';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequireRole } from '../../common/decorators/require-role.decorator';
import { paginationKeys } from '../../common/pagination';
import { JoiValidationPipe } from '../../common/pipes/joi-validation.pipe';
import { ApiJoiQuery } from '../../common/swagger';
import { RequireFeature } from '../entitlements/require-feature.decorator';
import { AuditQuery, AuditService, auditFilterKeys } from './audit.service';

const companyAuditQuerySchema = Joi.object({
  ...paginationKeys,
  ...auditFilterKeys,
});

@ApiTags('Audit log')
@ApiBearerAuth()
@Controller('audit-logs')
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  @Get()
  @RequireRole(Role.ADMIN)
  @RequireFeature('auditLog')
  @ApiOperation({
    summary:
      "List the company's audit log (ADMIN; requires the plan feature `auditLog`)",
  })
  @ApiJoiQuery(companyAuditQuerySchema)
  list(
    @CurrentUser() user: AuthUser,
    @Query(new JoiValidationPipe({ query: companyAuditQuerySchema }))
    query: Omit<AuditQuery, 'companyId'>,
  ) {
    return this.audit.list(
      { ...query, companyId: user.companyId },
      { tenantView: true },
    );
  }
}

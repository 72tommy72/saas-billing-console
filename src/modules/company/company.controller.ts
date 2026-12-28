import { Body, Controller, Get, Patch } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import type { AuthUser } from '../../common/app-request';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequireRole } from '../../common/decorators/require-role.decorator';
import { JoiValidationPipe } from '../../common/pipes/joi-validation.pipe';
import { ApiJoiBody } from '../../common/swagger';
import { CompanyService } from './company.service';
import {
  UpdateCompanyInput,
  updateCompanySchema,
} from './validation/company.schemas';

/** The signed-in user's own company (the tenant). Companies are created via /auth/register. */
@ApiTags('Company')
@ApiBearerAuth()
@Controller('company')
export class CompanyController {
  constructor(private readonly companies: CompanyService) {}

  @Get()
  @ApiOperation({ summary: "The signed-in user's company" })
  get(@CurrentUser() actor: AuthUser) {
    return this.companies.getCurrent(actor);
  }

  @Patch()
  @RequireRole(Role.ADMIN)
  @ApiOperation({ summary: 'Update the company profile (ADMIN)' })
  @ApiJoiBody(updateCompanySchema)
  update(
    @CurrentUser() actor: AuthUser,
    @Body(new JoiValidationPipe({ body: updateCompanySchema }))
    body: UpdateCompanyInput,
  ) {
    return this.companies.update(actor, body);
  }
}

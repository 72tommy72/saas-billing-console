import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../../common/app-request';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { EntitlementsService } from './entitlements.service';

@ApiTags('Entitlements')
@ApiBearerAuth()
@Controller('entitlements')
export class EntitlementsController {
  constructor(private readonly entitlements: EntitlementsService) {}

  @Get()
  @ApiOperation({
    summary: "The company's current plan features, limits and usage",
  })
  get(@CurrentUser() user: AuthUser) {
    return this.entitlements.forCompany(user.companyId);
  }
}

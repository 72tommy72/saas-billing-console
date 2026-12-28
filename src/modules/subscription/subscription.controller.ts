import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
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
import { SubscriptionService } from './subscription.service';
import {
  CancelSubscriptionInput,
  cancelSubscriptionSchema,
  ChangePlanInput,
  changePlanSchema,
  ListSubscriptionsQuery,
  listSubscriptionsQuerySchema,
} from './validation/subscription.schemas';

@ApiTags('Subscriptions')
@ApiBearerAuth()
@Controller('subscriptions')
export class SubscriptionController {
  constructor(private readonly subscriptions: SubscriptionService) {}

  @Get('current')
  @ApiOperation({
    summary: "The company's current subscription (404 when none)",
  })
  current(@CurrentUser() actor: AuthUser) {
    return this.subscriptions.current(actor);
  }

  @Get()
  @RequireRole(Role.ADMIN)
  @ApiOperation({ summary: 'Subscription history (ADMIN)' })
  @ApiJoiQuery(listSubscriptionsQuerySchema)
  list(
    @CurrentUser() actor: AuthUser,
    @Query(new JoiValidationPipe({ query: listSubscriptionsQuerySchema }))
    query: ListSubscriptionsQuery,
  ) {
    return this.subscriptions.list(actor, query);
  }

  @Post('current/cancel')
  @HttpCode(HttpStatus.OK)
  @RequireRole(Role.ADMIN)
  @ApiOperation({
    summary: 'Cancel at period end (default) or immediately (ADMIN)',
  })
  @ApiJoiBody(cancelSubscriptionSchema)
  cancel(
    @CurrentUser() actor: AuthUser,
    @Body(new JoiValidationPipe({ body: cancelSubscriptionSchema }))
    body: CancelSubscriptionInput,
  ) {
    return this.subscriptions.cancel(actor, body);
  }

  @Post('current/resume')
  @HttpCode(HttpStatus.OK)
  @RequireRole(Role.ADMIN)
  @ApiOperation({ summary: 'Undo a scheduled cancellation (ADMIN)' })
  resume(@CurrentUser() actor: AuthUser) {
    return this.subscriptions.resume(actor);
  }

  @Post('current/change-plan')
  @HttpCode(HttpStatus.OK)
  @RequireRole(Role.ADMIN)
  @ApiOperation({ summary: 'Upgrade or downgrade with proration (ADMIN)' })
  @ApiJoiBody(changePlanSchema)
  changePlan(
    @CurrentUser() actor: AuthUser,
    @Body(new JoiValidationPipe({ body: changePlanSchema }))
    body: ChangePlanInput,
  ) {
    return this.subscriptions.changePlan(actor, body);
  }
}

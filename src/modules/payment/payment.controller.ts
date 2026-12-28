import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import type { AuthUser } from '../../common/app-request';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequireRole } from '../../common/decorators/require-role.decorator';
import { JoiValidationPipe } from '../../common/pipes/joi-validation.pipe';
import { ApiJoiQuery } from '../../common/swagger';
import { idParam } from '../../common/validation';
import { PaymentService } from './payment.service';
import {
  ListPaymentsQuery,
  listPaymentsQuerySchema,
} from './validation/payment.schemas';

/**
 * Read-only. The former unauthenticated `POST /payments` was removed: payments are
 * recorded exclusively from verified Stripe webhook events.
 */
@ApiTags('Payments')
@ApiBearerAuth()
@RequireRole(Role.ADMIN)
@Controller('payments')
export class PaymentController {
  constructor(private readonly payments: PaymentService) {}

  @Get()
  @ApiOperation({ summary: "The company's payments, newest first (ADMIN)" })
  @ApiJoiQuery(listPaymentsQuerySchema)
  list(
    @CurrentUser() actor: AuthUser,
    @Query(new JoiValidationPipe({ query: listPaymentsQuerySchema }))
    query: ListPaymentsQuery,
  ) {
    return this.payments.list(actor, query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'One payment of the company (ADMIN)' })
  get(
    @CurrentUser() actor: AuthUser,
    @Param(new JoiValidationPipe(idParam)) param: { id: string },
  ) {
    return this.payments.get(actor, param.id);
  }
}

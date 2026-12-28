import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import type { AuthUser } from '../../common/app-request';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequireRole } from '../../common/decorators/require-role.decorator';
import { JoiValidationPipe } from '../../common/pipes/joi-validation.pipe';
import { ApiJoiBody, ApiJoiQuery } from '../../common/swagger';
import { idParam } from '../../common/validation';
import { PaymentProviderInfo } from '../payments/payment-provider.info';
import { BillingService } from './billing.service';
import {
  CreateCheckoutInput,
  createCheckoutSchema,
  CheckoutSessionParams,
  checkoutSessionParamsSchema,
  ListInvoicesQuery,
  listInvoicesQuerySchema,
} from './validation/billing.schemas';

@ApiTags('Billing')
@ApiBearerAuth()
@RequireRole(Role.ADMIN)
@Controller('billing')
export class BillingController {
  constructor(
    private readonly billing: BillingService,
    private readonly payments: PaymentProviderInfo,
  ) {}

  @Get('payment-provider')
  @ApiOperation({
    summary:
      'Which provider takes card payments in this deployment, and in which mode (ADMIN)',
  })
  paymentProvider() {
    return this.payments.describe();
  }

  @Post('checkout')
  @ApiOperation({
    summary:
      'Start a Stripe Checkout session for a plan (ADMIN). Redirect the browser to `url`.',
  })
  @ApiJoiBody(createCheckoutSchema)
  checkout(
    @CurrentUser() actor: AuthUser,
    @Body(new JoiValidationPipe({ body: createCheckoutSchema }))
    body: CreateCheckoutInput,
  ) {
    return this.billing.createCheckout(actor, body);
  }

  @Get('checkout/:id')
  @ApiOperation({
    summary:
      'Return checkout and projected subscription status for this company (ADMIN)',
  })
  checkoutStatus(
    @CurrentUser() actor: AuthUser,
    @Param(new JoiValidationPipe({ param: checkoutSessionParamsSchema }))
    params: CheckoutSessionParams,
  ) {
    return this.billing.checkoutStatus(actor, params.id);
  }

  @Post('portal')
  @ApiOperation({
    summary:
      'Open the Stripe customer portal (ADMIN). Redirect the browser to `url`.',
  })
  portal(@CurrentUser() actor: AuthUser) {
    return this.billing.createPortalSession(actor);
  }

  @Get('invoices')
  @ApiOperation({ summary: "The company's invoices, newest first (ADMIN)" })
  @ApiJoiQuery(listInvoicesQuerySchema)
  invoices(
    @CurrentUser() actor: AuthUser,
    @Query(new JoiValidationPipe({ query: listInvoicesQuerySchema }))
    query: ListInvoicesQuery,
  ) {
    return this.billing.listInvoices(actor, query);
  }

  @Get('invoices/:id')
  @ApiOperation({ summary: 'One invoice with line items and payments (ADMIN)' })
  invoice(
    @CurrentUser() actor: AuthUser,
    @Param(new JoiValidationPipe(idParam)) param: { id: string },
  ) {
    return this.billing.getInvoice(actor, param.id);
  }
}

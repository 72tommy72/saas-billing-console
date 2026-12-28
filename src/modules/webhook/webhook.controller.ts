import {
  Controller,
  Headers,
  HttpCode,
  HttpStatus,
  Post,
  Req,
} from '@nestjs/common';
import { ApiExcludeEndpoint, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import type { AppRequest } from '../../common/app-request';
import { Public } from '../../common/decorators/public.decorator';
import { WebhookService } from './webhook.service';

/**
 * Stripe calls this endpoint. It is public by design; authenticity is proven by the
 * Stripe-Signature header, verified against the raw request body.
 */
@ApiTags('Webhooks')
@Public()
@SkipThrottle()
@Controller('webhooks')
export class WebhookController {
  constructor(private readonly webhooks: WebhookService) {}

  @Post('stripe')
  @HttpCode(HttpStatus.OK)
  @ApiExcludeEndpoint()
  receive(
    @Req() req: AppRequest,
    @Headers('stripe-signature') signature?: string,
  ) {
    return this.webhooks.receive(req.rawBody, signature);
  }
}

import {
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { ApiExcludeEndpoint, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import type { AppRequest } from '../../common/app-request';
import { Public } from '../../common/decorators/public.decorator';
import { PaymobWebhookService } from './paymob-webhook.service';

/**
 * Paymob calls this endpoint after a payment attempt. It is public by design;
 * authenticity is proven by the HMAC over the raw body, verified against the
 * dashboard's HMAC secret.
 */
@ApiTags('Webhooks')
@Public()
@SkipThrottle()
@Controller('webhooks')
export class PaymobWebhookController {
  constructor(private readonly webhooks: PaymobWebhookService) {}

  @Post('paymob')
  @HttpCode(HttpStatus.OK)
  @ApiExcludeEndpoint()
  receive(@Req() req: AppRequest, @Query('hmac') hmac?: string) {
    return this.webhooks.receive(req.rawBody, hmac);
  }
}

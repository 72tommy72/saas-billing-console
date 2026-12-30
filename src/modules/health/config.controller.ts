import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { Public } from '../../common/decorators/public.decorator';
import { PaymentProviderInfo } from '../payments/payment-provider.info';

/**
 * What the console needs to know before anyone signs in: whether card payments
 * are simulated on this deployment. The web client asks for it on every load,
 * and until now that request had no route behind it and came back 404.
 */
@ApiTags('Config')
@Public()
@SkipThrottle()
@Controller('config')
export class ConfigController {
  constructor(private readonly payments: PaymentProviderInfo) {}

  @Get()
  @ApiOperation({
    summary: 'Public runtime flags: whether payments are simulated',
  })
  get() {
    return {
      simulated: !this.payments.stripeConfigured,
      provider: this.payments.provider,
      mode: this.payments.stripeMode,
    };
  }
}

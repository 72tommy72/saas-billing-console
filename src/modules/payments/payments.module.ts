import { Module } from '@nestjs/common';
import { PaymentProviderInfo } from './payment-provider.info';
import { PaymobCheckoutService } from './paymob-checkout.service';
import { PaymobClient } from './paymob.client';
import { PaymobWebhookController } from './paymob.controller';
import { PaymobSettings } from './paymob.settings';
import { PaymobWebhookService } from './paymob-webhook.service';

/**
 * Payment provider wiring: which provider is active, and the Paymob adapter that
 * takes the card payment and applies its verified callback.
 */
@Module({
  controllers: [PaymobWebhookController],
  providers: [
    PaymobSettings,
    PaymobClient,
    PaymobCheckoutService,
    PaymobWebhookService,
    PaymentProviderInfo,
  ],
  exports: [
    PaymobSettings,
    PaymobClient,
    PaymobCheckoutService,
    PaymobWebhookService,
    PaymentProviderInfo,
  ],
})
export class PaymentsModule {}

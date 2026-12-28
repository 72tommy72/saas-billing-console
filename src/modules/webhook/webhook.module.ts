import { Module } from '@nestjs/common';
import { BillingModule } from '../billing/billing.module';
import { PaymentModule } from '../payment/payment.module';
import { PaymentsModule } from '../payments/payments.module';
import { SubscriptionModule } from '../subscription/subscription.module';
import { StripeEventHandlers } from './stripe-event.handlers';
import { WebhookController } from './webhook.controller';
import { WebhookService } from './webhook.service';

@Module({
  imports: [SubscriptionModule, BillingModule, PaymentModule, PaymentsModule],
  controllers: [WebhookController],
  providers: [WebhookService, StripeEventHandlers],
  exports: [WebhookService],
})
export class WebhookModule {}

import { Module } from '@nestjs/common';
import { PaymentSyncService } from './payment-sync.service';
import { PaymentController } from './payment.controller';
import { PaymentService } from './payment.service';

@Module({
  controllers: [PaymentController],
  providers: [PaymentService, PaymentSyncService],
  exports: [PaymentSyncService],
})
export class PaymentModule {}

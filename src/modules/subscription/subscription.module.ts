import { Module } from '@nestjs/common';
import { SubscriptionSyncService } from './subscription-sync.service';
import { SubscriptionController } from './subscription.controller';
import { SubscriptionService } from './subscription.service';

@Module({
  controllers: [SubscriptionController],
  providers: [SubscriptionService, SubscriptionSyncService],
  exports: [SubscriptionService, SubscriptionSyncService],
})
export class SubscriptionModule {}

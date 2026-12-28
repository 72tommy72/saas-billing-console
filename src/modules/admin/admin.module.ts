import { Module } from '@nestjs/common';
import { SubscriptionModule } from '../subscription/subscription.module';
import { WebhookModule } from '../webhook/webhook.module';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';
import { ReconciliationService } from './reconciliation.service';

@Module({
  imports: [WebhookModule, SubscriptionModule],
  controllers: [AdminController],
  providers: [AdminService, ReconciliationService],
  exports: [ReconciliationService],
})
export class AdminModule {}

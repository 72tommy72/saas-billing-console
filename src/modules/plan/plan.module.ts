import { Module } from '@nestjs/common';
import { PaymentsModule } from '../payments/payments.module';
import { PlanController } from './plan.controller';
import { PlanService } from './plan.service';

@Module({
  imports: [PaymentsModule],
  controllers: [PlanController],
  providers: [PlanService],
})
export class PlanModule {}

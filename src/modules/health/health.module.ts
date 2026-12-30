import { Module } from '@nestjs/common';
import { PaymentsModule } from '../payments/payments.module';
import { ConfigController } from './config.controller';
import { HealthController } from './health.controller';

@Module({ imports: [PaymentsModule], controllers: [HealthController, ConfigController] })
export class HealthModule {}

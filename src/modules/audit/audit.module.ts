import { Global, Module } from '@nestjs/common';
import { EntitlementsModule } from '../entitlements/entitlements.module';
import { AuditController } from './audit.controller';
import { AuditService } from './audit.service';

@Global()
@Module({
  imports: [EntitlementsModule],
  controllers: [AuditController],
  providers: [AuditService],
  exports: [AuditService],
})
export class AuditModule {}

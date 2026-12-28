import { Module } from '@nestjs/common';
import { BackgroundModule } from '../../common/background/background.module';
import { EntitlementsModule } from '../entitlements/entitlements.module';
import { InvitationController } from './invitation.controller';
import { InvitationService } from './invitation.service';

@Module({
  imports: [BackgroundModule, EntitlementsModule],
  controllers: [InvitationController],
  providers: [InvitationService],
})
export class InvitationModule {}

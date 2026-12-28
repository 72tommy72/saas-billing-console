import { Module } from '@nestjs/common';
import { EntitlementsModule } from '../entitlements/entitlements.module';
import { UserController } from './user.controller';
import { UserService } from './user.service';

@Module({
  imports: [EntitlementsModule],
  controllers: [UserController],
  providers: [UserService],
})
export class UserModule {}

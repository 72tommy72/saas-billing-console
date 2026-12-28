import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { BackgroundModule } from '../../common/background/background.module';
import type { EnvVars } from '../../config/env.validation';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { EmailChangeService } from './email-change.service';
import { EmailVerificationService } from './email-verification.service';
import { MfaController } from './mfa/mfa.controller';
import { MfaService } from './mfa/mfa.service';
import { PasswordResetService } from './password-reset.service';
import { PasswordService } from './password.service';
import { SecurityNotifier } from './security-notifier.service';
import { TokenService } from './token.service';
import { UserTokenService } from './user-token.service';

@Global()
@Module({
  imports: [
    BackgroundModule,
    JwtModule.registerAsync({
      global: true,
      inject: [ConfigService],
      useFactory: (config: ConfigService<EnvVars, true>) => ({
        secret: config.get('JWT_ACCESS_SECRET', { infer: true }),
        signOptions: {
          expiresIn: config.get('JWT_ACCESS_TTL', { infer: true }),
          algorithm: 'HS256',
        },
        verifyOptions: { algorithms: ['HS256'] },
      }),
    }),
  ],
  controllers: [AuthController, MfaController],
  providers: [
    AuthService,
    PasswordService,
    TokenService,
    UserTokenService,
    PasswordResetService,
    EmailVerificationService,
    EmailChangeService,
    MfaService,
    SecurityNotifier,
  ],
  exports: [
    PasswordService,
    TokenService,
    UserTokenService,
    EmailVerificationService,
    MfaService,
    SecurityNotifier,
  ],
})
export class AuthModule {}

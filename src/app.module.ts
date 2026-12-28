import { ExecutionContext, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AUTH_THROTTLE_KEY } from './common/decorators/auth-throttle.decorator';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { RolesGuard } from './common/guards/roles.guard';
import { EnvVars, envValidationSchema } from './config/env.validation';
import { AdminModule } from './modules/admin/admin.module';
import { AuditModule } from './modules/audit/audit.module';
import { AuthModule } from './modules/auth/auth.module';
import { BillingModule } from './modules/billing/billing.module';
import { CompanyModule } from './modules/company/company.module';
import { EntitlementsModule } from './modules/entitlements/entitlements.module';
import { HealthModule } from './modules/health/health.module';
import { InvitationModule } from './modules/invitation/invitation.module';
import { MailModule } from './modules/mail/mail.module';
import { PaymentModule } from './modules/payment/payment.module';
import { PaymentsModule } from './modules/payments/payments.module';
import { PlanModule } from './modules/plan/plan.module';
import { StripeModule } from './modules/stripe/stripe.module';
import { SubscriptionModule } from './modules/subscription/subscription.module';
import { UserModule } from './modules/user/user.module';
import { WebhookModule } from './modules/webhook/webhook.module';
import { PrismaModule } from './prisma/prisma.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      // Tests configure the environment explicitly and must never pick up a local .env.
      ignoreEnvFile: process.env.NODE_ENV === 'test',
      validationSchema: envValidationSchema,
      validationOptions: { allowUnknown: true, abortEarly: false },
    }),
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<EnvVars, true>) => {
        const defaultLimit = config.get('THROTTLE_LIMIT', { infer: true });
        const authLimit = config.get('AUTH_THROTTLE_LIMIT', { infer: true });
        return {
          throttlers: [
            {
              name: 'default',
              ttl: config.get('THROTTLE_TTL_MS', { infer: true }),
              // Credential endpoints (login/register/refresh) get the stricter limit.
              limit: (context: ExecutionContext) =>
                Reflect.getMetadata(AUTH_THROTTLE_KEY, context.getHandler())
                  ? authLimit
                  : defaultLimit,
            },
          ],
        };
      },
    }),
    PrismaModule,
    MailModule,
    StripeModule,
    PaymentsModule,
    AuditModule,
    AuthModule,
    EntitlementsModule,
    UserModule,
    InvitationModule,
    CompanyModule,
    PlanModule,
    SubscriptionModule,
    BillingModule,
    PaymentModule,
    WebhookModule,
    AdminModule,
    HealthModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    // Order matters: rate limit -> authenticate -> authorise.
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
  ],
})
export class AppModule {}

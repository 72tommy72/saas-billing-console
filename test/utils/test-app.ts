import type { INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/app.setup';
import { BackgroundTasks } from '../../src/common/background/background-tasks.service';
import { MailService } from '../../src/modules/mail/mail.service';
import { StripeService } from '../../src/modules/stripe/stripe.service';
import { PrismaService } from '../../src/prisma/prisma.service';
import { FakeMailService } from './fake-mail';
import { FakeStripeService } from './fake-stripe';

export interface TestContext {
  app: INestApplication<App>;
  prisma: PrismaService;
  stripe: FakeStripeService;
  mail: FakeMailService;
  http: () => ReturnType<typeof request>;
  /** Waits for fire-and-forget work (emails) started by previous requests. */
  drain: () => Promise<void>;
}

/**
 * Boots the real AppModule with the production HTTP stack (configureApp) against the
 * test database. Only the Stripe network layer is replaced.
 */
export async function createTestApp(
  moduleClass: unknown = AppModule,
): Promise<TestContext> {
  const stripe = new FakeStripeService();
  const mail = new FakeMailService();
  const moduleRef = await Test.createTestingModule({
    imports: [moduleClass as any],
  })
    .overrideProvider(StripeService)
    .useValue(stripe)
    .overrideProvider(MailService)
    .useValue(mail)
    .compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>({
    rawBody: true,
    logger: process.env.TEST_LOGS ? undefined : false,
  });
  configureApp(app);
  await app.init();
  return {
    app: app as unknown as INestApplication<App>,
    prisma: app.get(PrismaService),
    stripe,
    mail,
    http: () => request(app.getHttpServer()),
    drain: () => app.get(BackgroundTasks).drain(),
  };
}

/**
 * Empties every application table (keeps the migrations table). Pass the context to
 * also wait for background work from the previous test and clear the mail outbox.
 */
export async function resetDatabase(
  target: PrismaService | TestContext,
): Promise<void> {
  const prisma = 'drain' in target ? target.prisma : target;
  if ('drain' in target) {
    await target.drain();
    target.mail.reset();
  }
  const tables = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename::text AS tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  if (!tables.length) return;
  const list = tables.map((t) => `"public"."${t.tablename}"`).join(', ');
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${list} CASCADE`);
}

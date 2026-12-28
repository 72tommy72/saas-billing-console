import {
  BillingInterval,
  Prisma,
  Role,
  SubscriptionStatus,
} from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { randomUUID } from 'node:crypto';
import { SecretBox } from '../../src/common/secret-box';
import { base32Decode, totp } from '../../src/modules/auth/mfa/totp';
import type { PrismaService } from '../../src/prisma/prisma.service';
import { TEST_MFA_SECRET, TEST_PASSWORD } from './constants';
import type { TestContext } from './test-app';

export const API = '/api/v1';
let counter = 0;
const unique = () => `${Date.now().toString(36)}${(++counter).toString(36)}`;

export interface Session {
  accessToken: string;
  refreshToken: string;
  user: { id: string; email: string; role: Role; companyId: string };
  auth: { Authorization: string };
}

/** Registers a new company + admin through the real API. */
export async function registerCompany(
  ctx: TestContext,
  overrides: Partial<{
    companyName: string;
    email: string;
    password: string;
    name: string;
  }> = {},
): Promise<Session> {
  const res = await ctx
    .http()
    .post(`${API}/auth/register`)
    .send({
      companyName: overrides.companyName ?? `Company ${unique()}`,
      name: overrides.name ?? 'Admin User',
      email: overrides.email ?? `admin-${unique()}@example.test`,
      password: overrides.password ?? TEST_PASSWORD,
    })
    .expect(201);
  return toSession(res.body);
}

export async function login(
  ctx: TestContext,
  email: string,
  password = TEST_PASSWORD,
): Promise<Session> {
  const res = await ctx
    .http()
    .post(`${API}/auth/login`)
    .send({ email, password })
    .expect(200);
  return toSession(res.body);
}

/** Adds a user to a company through the API and signs them in. */
export async function addUser(
  ctx: TestContext,
  admin: Session,
  role: 'ADMIN' | 'USER' = 'USER',
): Promise<Session> {
  const email = `user-${unique()}@example.test`;
  await ctx
    .http()
    .post(`${API}/users`)
    .set(admin.auth)
    .send({ name: 'Team Member', email, password: TEST_PASSWORD, role })
    .expect(201);
  return login(ctx, email);
}

/** Seals a TOTP secret exactly like MfaService does (same key and purpose). */
export function sealMfaSecret(secret: string): string {
  return new SecretBox(process.env.MFA_ENCRYPTION_KEY!, 'mfa-totp-secret').seal(
    secret,
  );
}

/**
 * The authenticator code for `secret` that the server will accept next: the current
 * step, or the next one when the current step was already used (replay protection).
 */
export async function nextMfaCode(
  ctx: TestContext,
  email: string,
  secret = TEST_MFA_SECRET,
): Promise<string> {
  const { mfaLastUsedStep } = await ctx.prisma.user.findUniqueOrThrow({
    where: { email },
    select: { mfaLastUsedStep: true },
  });
  const now = Date.now();
  const currentStep = Math.floor(now / 30_000);
  const offset =
    mfaLastUsedStep !== null && mfaLastUsedStep >= currentStep ? 1 : 0;
  return totp(base32Decode(secret), now + offset * 30_000);
}

/** Password + second factor through the real API. */
export async function loginWithMfa(
  ctx: TestContext,
  email: string,
  secret = TEST_MFA_SECRET,
): Promise<Session> {
  const first = await ctx
    .http()
    .post(`${API}/auth/login`)
    .send({ email, password: TEST_PASSWORD })
    .expect(200);
  const res = await ctx
    .http()
    .post(`${API}/auth/login/mfa`)
    .send({
      mfaToken: first.body.mfaToken,
      code: await nextMfaCode(ctx, email, secret),
    })
    .expect(200);
  return toSession(res.body);
}

/**
 * Platform operator, with two-factor authentication already set up (required for
 * SUPER_ADMIN). SUPER_ADMIN is never assignable through the API, only here/seed.
 */
export async function createSuperAdmin(
  ctx: TestContext,
  options: { withMfa?: boolean } = {},
): Promise<Session> {
  const withMfa = options.withMfa ?? true;
  const company = await ctx.prisma.company.create({
    data: {
      name: `Platform ${unique()}`,
      email: `platform-${unique()}@example.test`,
    },
  });
  const email = `root-${unique()}@example.test`;
  await ctx.prisma.user.create({
    data: {
      email,
      name: 'Platform Operator',
      password: await bcrypt.hash(TEST_PASSWORD, 10),
      role: Role.SUPER_ADMIN,
      companyId: company.id,
      ...(withMfa
        ? {
            mfaSecret: sealMfaSecret(TEST_MFA_SECRET),
            mfaEnabledAt: new Date(),
          }
        : {}),
    },
  });
  return withMfa ? loginWithMfa(ctx, email) : login(ctx, email);
}

export async function createPlan(
  prisma: PrismaService,
  overrides: Partial<Prisma.PlanUncheckedCreateInput> = {},
) {
  const id = randomUUID();
  const short = id.replace(/-/g, '').slice(0, 14);
  return prisma.plan.create({
    data: {
      id,
      name: overrides.name ?? `Plan ${unique()}`,
      unitAmount: 2900,
      currency: 'usd',
      interval: BillingInterval.MONTH,
      features: { maxUsers: 5, auditLog: true },
      stripeProductId: `prod_${short}`,
      stripePriceId: `price_${short}_0`,
      ...overrides,
    },
  });
}

/** Links a Stripe customer id to a company (normally done by checkout). */
export async function linkCustomer(
  prisma: PrismaService,
  companyId: string,
  customerId?: string,
) {
  const id = customerId ?? `cus_${unique()}`;
  await prisma.company.update({
    where: { id: companyId },
    data: { stripeCustomerId: id },
  });
  return id;
}

export async function createSubscription(
  prisma: PrismaService,
  input: {
    companyId: string;
    planId: string;
    status?: SubscriptionStatus;
    stripeCustomerId?: string;
    stripeSubscriptionId?: string;
    stripePriceId?: string | null;
    unitAmount?: number;
    currency?: string;
    interval?: BillingInterval;
    cancelAtPeriodEnd?: boolean;
  },
) {
  const customer =
    input.stripeCustomerId ??
    (await prisma.company.findUniqueOrThrow({ where: { id: input.companyId } }))
      .stripeCustomerId ??
    (await linkCustomer(prisma, input.companyId));
  return prisma.subscription.create({
    data: {
      companyId: input.companyId,
      planId: input.planId,
      stripeCustomerId: customer,
      stripeSubscriptionId: input.stripeSubscriptionId ?? `sub_${unique()}`,
      stripePriceId: input.stripePriceId ?? null,
      unitAmount: input.unitAmount ?? 2900,
      currency: input.currency ?? 'usd',
      interval: input.interval ?? BillingInterval.MONTH,
      status: input.status ?? SubscriptionStatus.ACTIVE,
      cancelAtPeriodEnd: input.cancelAtPeriodEnd ?? false,
      currentPeriodStart: new Date('2026-09-01T00:00:00Z'),
      currentPeriodEnd: new Date('2026-10-01T00:00:00Z'),
    },
  });
}

function toSession(body: any): Session {
  return {
    accessToken: body.accessToken,
    refreshToken: body.refreshToken,
    user: body.user,
    auth: { Authorization: `Bearer ${body.accessToken}` },
  };
}

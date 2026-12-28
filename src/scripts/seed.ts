/**
 * Idempotent seed: the platform company and its SUPER_ADMIN operator.
 * SUPER_ADMIN can never be created through the API, only here.
 *
 *   SEED_SUPER_ADMIN_EMAIL=ops@example.com SEED_SUPER_ADMIN_PASSWORD=... npm run db:seed
 *   (or, in the production image: node dist/scripts/seed.js)
 *
 * Plans are NOT seeded: create them through POST /api/v1/plans so each one gets its
 * Stripe product and price.
 */
import { Role } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { createScriptPrismaClient, loadEnv, requireEnv } from './script-utils';

async function main() {
  loadEnv();
  const email = requireEnv('SEED_SUPER_ADMIN_EMAIL').trim().toLowerCase();
  const password = requireEnv('SEED_SUPER_ADMIN_PASSWORD');
  const companyName =
    process.env.SEED_PLATFORM_COMPANY_NAME ?? 'Platform Operations';
  const rounds = Number(process.env.BCRYPT_ROUNDS ?? 12);

  if (
    password.length < 12 ||
    !/[A-Za-z]/.test(password) ||
    !/\d/.test(password)
  ) {
    console.error(
      'SEED_SUPER_ADMIN_PASSWORD must be at least 12 characters with letters and digits',
    );
    process.exit(1);
  }

  const prisma = createScriptPrismaClient();
  try {
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      if (existing.role !== Role.SUPER_ADMIN) {
        console.error(
          `User ${email} exists but is not a SUPER_ADMIN; refusing to change it.`,
        );
        process.exit(1);
      }
      console.log(`SUPER_ADMIN ${email} already exists; nothing to do.`);
      return;
    }

    const hash = await bcrypt.hash(password, rounds);
    await prisma.$transaction(async (tx) => {
      const company =
        (await tx.company.findUnique({ where: { email } })) ??
        (await tx.company.create({ data: { name: companyName, email } }));
      await tx.user.create({
        data: {
          email,
          password: hash,
          name: 'Platform Operator',
          role: Role.SUPER_ADMIN,
          companyId: company.id,
        },
      });
      await tx.auditLog.create({
        data: {
          companyId: company.id,
          actorType: 'SYSTEM',
          action: 'seed.super_admin_created',
          entityType: 'User',
          metadata: { email },
        },
      });
    });
    console.log(`Created SUPER_ADMIN ${email}.`);
    console.log(
      'Sign in and set up two-factor authentication (POST /api/v1/auth/mfa/setup, then /enable): the admin API stays locked until you do.',
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

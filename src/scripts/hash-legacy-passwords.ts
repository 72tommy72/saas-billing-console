/**
 * One-off remediation for users created by the legacy API, which stored passwords in
 * plain text AND returned them from the unauthenticated GET /user endpoint.
 *
 * Default (recommended): those passwords must be treated as leaked, so each affected
 * account gets a random, unusable password. A company admin (or the platform operator)
 * then sets a new one via PATCH /api/v1/users/:id.
 *
 *   node dist/scripts/hash-legacy-passwords.js            # invalidate (default)
 *   node dist/scripts/hash-legacy-passwords.js --keep     # hash the existing values instead
 *   node dist/scripts/hash-legacy-passwords.js --dry-run  # only report
 */
import * as bcrypt from 'bcrypt';
import { randomBytes } from 'node:crypto';
import { createScriptPrismaClient, loadEnv } from './script-utils';

const BCRYPT_HASH = /^\$2[aby]\$\d{2}\$/;

async function main() {
  loadEnv();
  const keep = process.argv.includes('--keep');
  const dryRun = process.argv.includes('--dry-run');
  const rounds = Number(process.env.BCRYPT_ROUNDS ?? 12);
  const prisma = createScriptPrismaClient();

  try {
    const users = await prisma.user.findMany({
      select: { id: true, email: true, password: true, companyId: true },
    });
    const legacy = users.filter((u) => !BCRYPT_HASH.test(u.password));
    console.log(
      `${legacy.length} of ${users.length} users have a non-bcrypt password.`,
    );
    if (dryRun || legacy.length === 0) {
      legacy.forEach((u) => console.log(`  - ${u.email}`));
      return;
    }

    for (const user of legacy) {
      const secret = keep
        ? user.password
        : randomBytes(32).toString('base64url');
      const hash = await bcrypt.hash(secret, rounds);
      await prisma.$transaction([
        prisma.user.update({
          where: { id: user.id },
          data: { password: hash },
        }),
        prisma.refreshToken.updateMany({
          where: { userId: user.id, revokedAt: null },
          data: { revokedAt: new Date() },
        }),
        prisma.auditLog.create({
          data: {
            companyId: user.companyId,
            actorType: 'SYSTEM',
            action: keep
              ? 'user.legacy_password_hashed'
              : 'user.legacy_password_invalidated',
            entityType: 'User',
            entityId: user.id,
          },
        }),
      ]);
      console.log(`  ${keep ? 'hashed' : 'invalidated'}: ${user.email}`);
    }
    if (!keep) {
      console.log(
        'Affected users must get a new password from an admin (PATCH /api/v1/users/:id).',
      );
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

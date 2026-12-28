/**
 * Operator break-glass: removes a user's two-factor authentication and signs them out,
 * for example a SUPER_ADMIN who lost both their phone and their recovery codes.
 * Company members should normally be reset by their ADMIN (DELETE /api/v1/users/:id/mfa).
 *
 *   npm run mfa:reset -- user@example.com
 *   (or, in the production image: node dist/scripts/reset-mfa.js user@example.com)
 *
 * Verify the person's identity out of band before running this.
 */
import { createScriptPrismaClient, loadEnv } from './script-utils';

async function main() {
  loadEnv();
  const email = process.argv[2]?.trim().toLowerCase();
  if (!email) {
    console.error('Usage: reset-mfa <email>');
    process.exit(1);
  }

  const prisma = createScriptPrismaClient();
  try {
    const user = await prisma.user.findUnique({
      where: { email },
      select: { id: true, companyId: true, mfaEnabledAt: true },
    });
    if (!user) {
      console.error(`No user with email ${email}`);
      process.exit(1);
    }
    if (!user.mfaEnabledAt) {
      console.log(
        `${email} does not have two-factor authentication; nothing to do.`,
      );
      return;
    }
    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: user.id },
        data: {
          mfaSecret: null,
          mfaEnabledAt: null,
          mfaLastUsedStep: null,
          mfaRecoveryCodes: [],
          mfaFailedAttempts: 0,
          mfaLockedUntil: null,
        },
      });
      // Sign out everywhere, like the API does (refresh AND access tokens).
      const now = new Date();
      await tx.user.update({
        where: { id: user.id },
        data: { sessionsValidFrom: now },
      });
      await tx.refreshToken.updateMany({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: now },
      });
      await tx.auditLog.create({
        data: {
          companyId: user.companyId,
          actorType: 'SYSTEM',
          action: 'mfa.reset_by_operator',
          entityType: 'User',
          entityId: user.id,
        },
      });
    });
    console.log(
      `Two-factor authentication removed for ${email}; all sessions signed out. They must set it up again at next sign-in.`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

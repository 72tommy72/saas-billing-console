import { InvitationStatus } from '@prisma/client';
import type { Db } from '../../prisma/prisma.service';

/**
 * Once an address has an account (sign-up, direct add, accepted invitation, email
 * change), its pending invitations can never be accepted: emails are unique, so a
 * person belongs to one company. Revoke them so they stop holding seats.
 *
 * Rows another transaction is working on right now are skipped (SKIP LOCKED) instead
 * of waited for, so this never deadlocks with a concurrent acceptance; that other
 * transaction then fails on the unique email anyway.
 */
export async function retirePendingInvitations(
  db: Db,
  email: string,
): Promise<void> {
  const rows = await db.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "Invitation"
    WHERE "email" = ${email} AND "status" = 'PENDING'
    FOR UPDATE SKIP LOCKED`;
  if (rows.length === 0) return;
  await db.invitation.updateMany({
    where: { id: { in: rows.map((row) => row.id) } },
    data: { status: InvitationStatus.REVOKED },
  });
}

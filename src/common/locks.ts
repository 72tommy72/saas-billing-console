import type { Db } from '../prisma/prisma.service';

// Both locks use FOR NO KEY UPDATE: they serialise the flows that take them, but don't
// block inserts of rows that merely reference the locked row (foreign keys take KEY
// SHARE locks), such as audit entries. That keeps unrelated writes flowing and avoids
// deadlocks between a company-level and a user-level flow.

/**
 * Locks a user's row until the surrounding transaction ends. Every flow that changes a
 * user's credentials or sessions takes this lock FIRST (before refresh-token or emailed
 * token rows), which serialises them per user and keeps the lock order deadlock-free.
 * Outside a transaction it is a harmless no-op.
 */
export async function lockUserRow(db: Db, userId: string): Promise<void> {
  await db.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${userId} FOR NO KEY UPDATE`;
}

/**
 * Locks a company's row until the surrounding transaction ends. Serialises seat
 * changes (adding users, inviting, accepting invitations) so two concurrent requests
 * can't both take the last seat. Company is always locked before any user row.
 */
export async function lockCompanyRow(db: Db, companyId: string): Promise<void> {
  await db.$queryRaw`SELECT "id" FROM "Company" WHERE "id" = ${companyId} FOR NO KEY UPDATE`;
}

/** Serializes provider reads and writes even before a local subscription row exists. */
export async function lockStripeSubscription(
  db: Db,
  id: string,
): Promise<void> {
  await db.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`stripe-subscription:${id}`}, 0))`;
}

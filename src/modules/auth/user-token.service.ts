import { BadRequestException, Injectable } from '@nestjs/common';
import { UserTokenPurpose } from '@prisma/client';
import { randomToken, sha256 } from '../../common/crypto';
import { lockUserRow } from '../../common/locks';
import { Db, PrismaTx } from '../../prisma/prisma.service';

export interface ConsumedUserToken {
  userId: string;
  /** The address the link was sent to. Callers reject it if the user's email changed. */
  email: string;
  createdAt: Date;
}

/**
 * Single-use tokens delivered by email. Only a SHA-256 hash is stored, only the newest
 * token of each purpose works, and unknown, used and expired tokens are rejected with
 * the same error so the response reveals nothing.
 */
@Injectable()
export class UserTokenService {
  async issue(
    db: Db,
    input: {
      userId: string;
      email: string;
      purpose: UserTokenPurpose;
      ttlMs: number;
    },
  ): Promise<string> {
    await this.revokeAll(db, input.userId, input.purpose);
    const token = randomToken(32);
    await db.userToken.create({
      data: {
        userId: input.userId,
        email: input.email,
        purpose: input.purpose,
        tokenHash: sha256(token),
        expiresAt: new Date(Date.now() + input.ttlMs),
      },
    });
    return token;
  }

  /** When the newest token of this purpose was issued, for resend cool-downs. */
  async lastIssuedAt(
    db: Db,
    userId: string,
    purpose: UserTokenPurpose,
  ): Promise<Date | null> {
    const row = await db.userToken.findFirst({
      where: { userId, purpose },
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true },
    });
    return row?.createdAt ?? null;
  }

  /**
   * Marks the token used. Call inside the transaction that applies its effect; the
   * user's row is locked first (see lockUserRow).
   */
  async consume(
    tx: PrismaTx,
    token: string,
    purpose: UserTokenPurpose,
  ): Promise<ConsumedUserToken> {
    const row = await tx.userToken.findUnique({
      where: { tokenHash: sha256(token) },
      select: {
        id: true,
        userId: true,
        email: true,
        purpose: true,
        createdAt: true,
      },
    });
    if (!row || row.purpose !== purpose) throw invalidUserToken();
    await lockUserRow(tx, row.userId);
    // Conditional update: two concurrent requests cannot both use the same token.
    const { count } = await tx.userToken.updateMany({
      where: { id: row.id, usedAt: null, expiresAt: { gt: new Date() } },
      data: { usedAt: new Date() },
    });
    if (count !== 1) throw invalidUserToken();
    return { userId: row.userId, email: row.email, createdAt: row.createdAt };
  }

  async revokeAll(
    db: Db,
    userId: string,
    purpose?: UserTokenPurpose,
  ): Promise<void> {
    await db.userToken.deleteMany({
      where: { userId, ...(purpose ? { purpose } : {}) },
    });
  }
}

export function invalidUserToken() {
  return new BadRequestException({
    code: 'INVALID_OR_EXPIRED_TOKEN',
    message: 'This link is invalid or has expired. Please request a new one.',
  });
}

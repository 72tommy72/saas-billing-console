import {
  BadRequestException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { AuditActorType, Role, UserTokenPurpose } from '@prisma/client';
import { randomBytes } from 'node:crypto';
import { sha256 } from '../../common/crypto';
import { lockUserRow } from '../../common/locks';
import type { AccessTokenPayload } from '../../common/guards/jwt-auth.guard';
import type { EnvVars } from '../../config/env.validation';
import { Db, PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';

export interface TokenPair {
  tokenType: 'Bearer';
  accessToken: string;
  /** Seconds until the access token expires. */
  expiresIn: number;
  refreshToken: string;
  refreshTokenExpiresAt: string;
}

interface TokenSubject {
  id: string;
  companyId: string;
  role: Role;
}

/** Replays of a just-rotated token (e.g. two tabs refreshing at once) are not theft. */
const REUSE_GRACE_MS = 10_000;

/**
 * Short-lived JWT access tokens plus opaque refresh tokens. Refresh tokens are stored
 * only as SHA-256 hashes, are single-use (rotated on every refresh), and re-use of a
 * rotated token revokes every session of that user (token theft detection).
 */
@Injectable()
export class TokenService {
  private readonly logger = new Logger(TokenService.name);
  private readonly refreshTtlMs: number;

  constructor(
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    config: ConfigService<EnvVars, true>,
  ) {
    this.refreshTtlMs =
      config.get('JWT_REFRESH_TTL_DAYS', { infer: true }) * 24 * 60 * 60 * 1000;
  }

  async issue(subject: TokenSubject, db: Db = this.prisma): Promise<TokenPair> {
    const payload: AccessTokenPayload = {
      sub: subject.id,
      companyId: subject.companyId,
      role: subject.role,
      typ: 'access',
    };
    const accessToken = await this.jwt.signAsync(payload);
    const { exp, iat } = this.jwt.decode<{ exp: number; iat: number }>(
      accessToken,
    );

    const refreshToken = randomBytes(48).toString('base64url');
    const expiresAt = new Date(Date.now() + this.refreshTtlMs);
    const now = new Date();
    // Housekeeping: drop this user's expired refresh tokens.
    await db.refreshToken.deleteMany({
      where: { userId: subject.id, expiresAt: { lt: now } },
    });
    await db.refreshToken.create({
      data: { userId: subject.id, tokenHash: sha256(refreshToken), expiresAt },
    });

    return {
      tokenType: 'Bearer',
      accessToken,
      expiresIn: exp - iat,
      refreshToken,
      refreshTokenExpiresAt: expiresAt.toISOString(),
    };
  }

  async rotate(refreshToken: string): Promise<TokenPair> {
    const tokenHash = sha256(refreshToken);
    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: {
        user: {
          select: {
            id: true,
            companyId: true,
            role: true,
            company: { select: { deletedAt: true } },
          },
        },
      },
    });

    if (!stored) throw invalidRefresh();

    if (stored.revokedAt) {
      // Only a token that was ROTATED (has a successor) signals theft when replayed.
      // Tokens revoked by a password change or company deactivation are simply dead,
      // and a replay within a few seconds of rotation is a client double-submit.
      const rotated = stored.replacedById !== null;
      const withinGrace =
        Date.now() - stored.revokedAt.getTime() < REUSE_GRACE_MS;
      if (!rotated || withinGrace) throw invalidRefresh();

      await this.prisma.$transaction(async (tx) => {
        await this.revokeAllForUser(stored.userId, tx);
        await this.audit.record(
          {
            companyId: stored.user.companyId,
            actorUserId: stored.userId,
            actorType: AuditActorType.SYSTEM,
            action: 'auth.refresh_token_reuse_detected',
            entityType: 'User',
            entityId: stored.userId,
          },
          tx,
        );
      });
      this.logger.warn({
        msg: 'refresh token reuse detected; all sessions revoked',
        userId: stored.userId,
      });
      throw new UnauthorizedException({
        code: 'REFRESH_TOKEN_REUSED',
        message: 'Refresh token was already used; please sign in again',
      });
    }
    if (stored.expiresAt <= new Date() || stored.user.company.deletedAt) {
      throw invalidRefresh();
    }

    return this.prisma.$transaction(async (tx) => {
      // Serialised with revokeAllForUser: a rotation can never slip a new token past a
      // concurrent "sign out everywhere" (password reset, MFA change, admin action).
      await lockUserRow(tx, stored.userId);
      // Only one concurrent request can win the rotation.
      const { count } = await tx.refreshToken.updateMany({
        where: { id: stored.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      if (count !== 1) throw invalidRefresh();

      const pair = await this.issue(stored.user, tx);
      const next = await tx.refreshToken.findUniqueOrThrow({
        where: { tokenHash: sha256(pair.refreshToken) },
        select: { id: true },
      });
      await tx.refreshToken.update({
        where: { id: stored.id },
        data: { replacedById: next.id },
      });
      return pair;
    });
  }

  /**
   * Logout deletes the token (rather than marking it revoked) so that presenting it
   * again is a plain "invalid token", not a theft signal that would end other sessions.
   */
  async revoke(userId: string, refreshToken: string): Promise<void> {
    await this.prisma.refreshToken.deleteMany({
      where: { tokenHash: sha256(refreshToken), userId },
    });
  }

  /**
   * "Sign out other devices": ends every session (refresh and access tokens) and
   * returns a fresh pair for the caller, all in one transaction.
   */
  async revokeOthers(
    subject: TokenSubject,
    currentRefreshToken: string,
  ): Promise<TokenPair> {
    return this.prisma.$transaction(async (tx) => {
      await lockUserRow(tx, subject.id);
      // Proof of a live session on this device, not just a (short-lived) access token:
      // a leaked access token alone must not mint a long-lived session.
      const current = await tx.refreshToken.findFirst({
        where: {
          tokenHash: sha256(currentRefreshToken),
          userId: subject.id,
          revokedAt: null,
          expiresAt: { gt: new Date() },
        },
        select: { id: true },
      });
      if (!current) {
        throw new BadRequestException({
          code: 'INVALID_REFRESH_TOKEN',
          message: "Send this device's current refresh token",
        });
      }
      await this.revokeAllForUser(subject.id, tx);
      const pair = await this.issue(subject, tx);
      await this.audit.record(
        {
          companyId: subject.companyId,
          actorUserId: subject.id,
          actorType: AuditActorType.USER,
          action: 'auth.signed_out_other_sessions',
          entityType: 'User',
          entityId: subject.id,
        },
        tx,
      );
      return pair;
    });
  }

  /**
   * Signs the user out everywhere: every refresh token is revoked, every access token
   * issued before now is rejected by JwtAuthGuard (sessionsValidFrom), and a pending
   * sign-in email change is cancelled (it may have been requested by whoever this
   * sign-out is meant to lock out). Pass the transaction client; the user's row is
   * locked first (see lockUserRow).
   */
  async revokeAllForUser(userId: string, db: Db = this.prisma): Promise<void> {
    await lockUserRow(db, userId);
    const now = new Date();
    await db.user.update({
      where: { id: userId },
      data: { sessionsValidFrom: now },
    });
    await db.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: now },
    });
    await db.userToken.deleteMany({
      where: { userId, purpose: UserTokenPurpose.EMAIL_CHANGE },
    });
  }
}

function invalidRefresh() {
  return new UnauthorizedException({
    code: 'INVALID_REFRESH_TOKEN',
    message: 'Invalid or expired refresh token',
  });
}

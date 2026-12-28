import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuditActorType, UserTokenPurpose } from '@prisma/client';
import { BackgroundTasks } from '../../common/background/background-tasks.service';
import { lockUserRow } from '../../common/locks';
import type { EnvVars } from '../../config/env.validation';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { MailService } from '../mail/mail.service';
import { passwordResetEmail } from '../mail/mail.templates';
import { PasswordService } from './password.service';
import { SecurityNotifier } from './security-notifier.service';
import { TokenService } from './token.service';
import { invalidUserToken, UserTokenService } from './user-token.service';

/** One reset email per account per minute, whatever the request rate. */
const RESEND_COOLDOWN_MS = 60_000;

/**
 * "Forgot password" by emailed link. Also the recovery path for legacy accounts whose
 * plaintext passwords were invalidated by `passwords:hash-legacy`.
 */
@Injectable()
export class PasswordResetService {
  private readonly ttlMinutes: number;
  private readonly frontendUrl: string;
  private readonly appName: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly userTokens: UserTokenService,
    private readonly passwords: PasswordService,
    private readonly sessions: TokenService,
    private readonly audit: AuditService,
    private readonly mail: MailService,
    private readonly background: BackgroundTasks,
    private readonly notifier: SecurityNotifier,
    config: ConfigService<EnvVars, true>,
  ) {
    this.ttlMinutes = config.get('PASSWORD_RESET_TTL_MINUTES', { infer: true });
    this.frontendUrl = config
      .get('FRONTEND_URL', { infer: true })
      .replace(/\/+$/, '');
    this.appName = config.get('APP_NAME', { infer: true });
  }

  /**
   * Answers identically whether or not the account exists. Even the lookup runs after
   * the response, so response timing does not reveal registered addresses either.
   */
  request(email: string): void {
    this.background.run('password-reset-email', () => this.sendLink(email));
  }

  async reset(token: string, newPassword: string): Promise<void> {
    const hash = await this.passwords.hash(newPassword);
    const userId = await this.prisma.$transaction(async (tx) => {
      const consumed = await this.userTokens.consume(
        tx,
        token,
        UserTokenPurpose.PASSWORD_RESET,
      );
      const user = await tx.user.findUnique({
        where: { id: consumed.userId },
        select: {
          id: true,
          email: true,
          companyId: true,
          emailVerifiedAt: true,
          company: { select: { deletedAt: true } },
        },
      });
      // A link sent to a previous address must not reset the account.
      if (!user || user.email !== consumed.email || user.company.deletedAt) {
        throw invalidUserToken();
      }
      await tx.user.update({
        where: { id: user.id },
        data: {
          password: hash,
          // Following the emailed link proves ownership of the address.
          emailVerifiedAt: user.emailVerifiedAt ?? new Date(),
        },
      });
      await this.userTokens.revokeAll(
        tx,
        user.id,
        UserTokenPurpose.PASSWORD_RESET,
      );
      await this.sessions.revokeAllForUser(user.id, tx);
      await this.audit.record(
        {
          companyId: user.companyId,
          actorUserId: user.id,
          actorType: AuditActorType.USER,
          action: 'auth.password_reset',
          entityType: 'User',
          entityId: user.id,
        },
        tx,
      );
      return user.id;
    });
    this.notifier.notify(userId, 'password_reset');
  }

  private async sendLink(email: string): Promise<void> {
    const found = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });
    if (!found) return;

    const issued = await this.prisma.$transaction(async (tx) => {
      // Everything below runs under the user's row lock, so concurrent requests can't
      // both pass the cool-down or leave two live links behind, and the address is
      // re-read after any concurrent email change.
      await lockUserRow(tx, found.id);
      const user = await tx.user.findUnique({
        where: { id: found.id },
        select: {
          id: true,
          email: true,
          name: true,
          companyId: true,
          company: { select: { deletedAt: true } },
        },
      });
      if (!user || user.email !== email || user.company.deletedAt) return null;
      const last = await this.userTokens.lastIssuedAt(
        tx,
        user.id,
        UserTokenPurpose.PASSWORD_RESET,
      );
      if (last && Date.now() - last.getTime() < RESEND_COOLDOWN_MS) return null;
      const token = await this.userTokens.issue(tx, {
        userId: user.id,
        email: user.email,
        purpose: UserTokenPurpose.PASSWORD_RESET,
        ttlMs: this.ttlMinutes * 60_000,
      });
      await this.audit.record(
        {
          companyId: user.companyId,
          actorType: AuditActorType.SYSTEM,
          action: 'auth.password_reset_requested',
          entityType: 'User',
          entityId: user.id,
        },
        tx,
      );
      return { token, user };
    });
    if (!issued) return;
    const { token, user } = issued;

    await this.mail.send({
      to: user.email,
      ...passwordResetEmail({
        appName: this.appName,
        name: user.name,
        link: `${this.frontendUrl}/reset-password?token=${token}`,
        ttlMinutes: this.ttlMinutes,
      }),
    });
  }
}

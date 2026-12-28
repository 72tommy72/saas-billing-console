import { ConflictException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuditActorType, UserTokenPurpose } from '@prisma/client';
import type { AuthUser } from '../../common/app-request';
import { BackgroundTasks } from '../../common/background/background-tasks.service';
import { lockUserRow } from '../../common/locks';
import type { EnvVars } from '../../config/env.validation';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { MailService } from '../mail/mail.service';
import {
  emailVerificationEmail,
  VerificationReason,
} from '../mail/mail.templates';
import { invalidUserToken, UserTokenService } from './user-token.service';

/**
 * Proves that a user owns their email address. Verification is informational (exposed
 * as `emailVerified`); it does not block sign-in, so existing accounts keep working.
 */
@Injectable()
export class EmailVerificationService {
  private readonly ttlHours: number;
  private readonly frontendUrl: string;
  private readonly appName: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly userTokens: UserTokenService,
    private readonly audit: AuditService,
    private readonly mail: MailService,
    private readonly background: BackgroundTasks,
    config: ConfigService<EnvVars, true>,
  ) {
    this.ttlHours = config.get('EMAIL_VERIFICATION_TTL_HOURS', { infer: true });
    this.frontendUrl = config
      .get('FRONTEND_URL', { infer: true })
      .replace(/\/+$/, '');
    this.appName = config.get('APP_NAME', { infer: true });
  }

  /**
   * Emails a verification link to the user's current address. Call it after the
   * transaction that created or changed the user has committed.
   */
  sendLink(userId: string, reason: VerificationReason): void {
    this.background.run('email-verification', () =>
      this.issueAndSend(userId, reason),
    );
  }

  async resend(actor: AuthUser): Promise<void> {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: actor.id },
      select: { emailVerifiedAt: true },
    });
    if (user.emailVerifiedAt) {
      throw new ConflictException({
        code: 'EMAIL_ALREADY_VERIFIED',
        message: 'Your email address is already verified',
      });
    }
    this.sendLink(actor.id, 'resend');
  }

  async verify(token: string): Promise<{ emailVerified: true }> {
    await this.prisma.$transaction(async (tx) => {
      const consumed = await this.userTokens.consume(
        tx,
        token,
        UserTokenPurpose.EMAIL_VERIFICATION,
      );
      const user = await tx.user.findUnique({
        where: { id: consumed.userId },
        select: {
          id: true,
          email: true,
          companyId: true,
          emailVerifiedAt: true,
        },
      });
      // A link sent to a previous address must not verify the new one.
      if (!user || user.email !== consumed.email) throw invalidUserToken();
      if (user.emailVerifiedAt) return;
      await tx.user.update({
        where: { id: user.id },
        data: { emailVerifiedAt: new Date() },
      });
      await this.audit.record(
        {
          companyId: user.companyId,
          actorUserId: user.id,
          actorType: AuditActorType.USER,
          action: 'auth.email_verified',
          entityType: 'User',
          entityId: user.id,
        },
        tx,
      );
    });
    return { emailVerified: true };
  }

  private async issueAndSend(
    userId: string,
    reason: VerificationReason,
  ): Promise<void> {
    // Read under the user's row lock: a task queued before an email change must use
    // the current address (and must not replace the link sent to it).
    const issued = await this.prisma.$transaction(async (tx) => {
      await lockUserRow(tx, userId);
      const user = await tx.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          email: true,
          name: true,
          emailVerifiedAt: true,
          company: { select: { name: true, deletedAt: true } },
        },
      });
      if (!user || user.emailVerifiedAt || user.company.deletedAt) return null;
      const token = await this.userTokens.issue(tx, {
        userId: user.id,
        email: user.email,
        purpose: UserTokenPurpose.EMAIL_VERIFICATION,
        ttlMs: this.ttlHours * 3_600_000,
      });
      return { token, user };
    });
    if (!issued) return;
    const { token, user } = issued;
    await this.mail.send({
      to: user.email,
      ...emailVerificationEmail({
        appName: this.appName,
        name: user.name,
        companyName: user.company.name,
        link: `${this.frontendUrl}/verify-email?token=${token}`,
        ttlHours: this.ttlHours,
        reason,
      }),
    });
  }
}

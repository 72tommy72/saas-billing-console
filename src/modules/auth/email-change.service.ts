import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuditActorType, UserTokenPurpose } from '@prisma/client';
import type { AuthUser } from '../../common/app-request';
import { BackgroundTasks } from '../../common/background/background-tasks.service';
import { lockUserRow } from '../../common/locks';
import type { EnvVars } from '../../config/env.validation';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { retirePendingInvitations } from '../invitation/retire-invitations';
import { MailService } from '../mail/mail.service';
import { emailChangeConfirmationEmail } from '../mail/mail.templates';
import { PasswordService } from './password.service';
import { SecurityNotifier } from './security-notifier.service';
import { invalidUserToken, UserTokenService } from './user-token.service';

/**
 * Self-service change of the sign-in email. Nothing changes until the user opens the
 * link sent to the NEW address (a typo can't lock them out); the current address is
 * told about the request and, afterwards, about the change.
 */
@Injectable()
export class EmailChangeService {
  private readonly ttlHours: number;
  private readonly frontendUrl: string;
  private readonly appName: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly userTokens: UserTokenService,
    private readonly passwords: PasswordService,
    private readonly audit: AuditService,
    private readonly mail: MailService,
    private readonly notifier: SecurityNotifier,
    private readonly background: BackgroundTasks,
    config: ConfigService<EnvVars, true>,
  ) {
    this.ttlHours = config.get('EMAIL_VERIFICATION_TTL_HOURS', { infer: true });
    this.frontendUrl = config
      .get('FRONTEND_URL', { infer: true })
      .replace(/\/+$/, '');
    this.appName = config.get('APP_NAME', { infer: true });
  }

  async request(
    actor: AuthUser,
    input: { newEmail: string; password: string },
  ): Promise<void> {
    const token = await this.prisma.$transaction(async (tx) => {
      await lockUserRow(tx, actor.id);
      const user = await tx.user.findUniqueOrThrow({
        where: { id: actor.id },
        select: { email: true, password: true, companyId: true },
      });
      if (!(await this.passwords.verify(input.password, user.password))) {
        throw new BadRequestException({
          code: 'INVALID_CREDENTIALS',
          message: 'Password is incorrect',
        });
      }
      if (input.newEmail === user.email) {
        throw new BadRequestException({
          code: 'SAME_EMAIL',
          message: 'That is already your email address',
        });
      }
      const taken = await tx.user.findUnique({
        where: { email: input.newEmail },
        select: { id: true },
      });
      if (taken) {
        throw new ConflictException({
          code: 'EMAIL_ALREADY_REGISTERED',
          message: 'An account with this email already exists',
        });
      }
      const issued = await this.userTokens.issue(tx, {
        userId: actor.id,
        email: input.newEmail,
        purpose: UserTokenPurpose.EMAIL_CHANGE,
        ttlMs: this.ttlHours * 3_600_000,
      });
      await this.audit.record(
        {
          companyId: user.companyId,
          actorUserId: actor.id,
          actorType: AuditActorType.USER,
          action: 'auth.email_change_requested',
          entityType: 'User',
          entityId: actor.id,
        },
        tx,
      );
      return issued;
    });

    this.background.run('email-change-confirmation', () =>
      this.mail.send({
        to: input.newEmail,
        ...emailChangeConfirmationEmail({
          appName: this.appName,
          name: actor.name,
          link: `${this.frontendUrl}/confirm-email-change?token=${token}`,
          ttlHours: this.ttlHours,
        }),
      }),
    );
    this.notifier.notify(actor.id, 'email_change_requested', {
      newEmail: input.newEmail,
    });
  }

  async confirm(token: string): Promise<{ email: string }> {
    const result = await this.prisma.$transaction(async (tx) => {
      const consumed = await this.userTokens.consume(
        tx,
        token,
        UserTokenPurpose.EMAIL_CHANGE,
      );
      const user = await tx.user.findUnique({
        where: { id: consumed.userId },
        select: {
          id: true,
          email: true,
          companyId: true,
          sessionsValidFrom: true,
          company: { select: { deletedAt: true } },
        },
      });
      if (!user || user.company.deletedAt) throw invalidUserToken();
      // Belt and braces: a request made before a password reset / sign-out-everywhere
      // is void (those flows also delete it).
      if (
        user.sessionsValidFrom &&
        consumed.createdAt < user.sessionsValidFrom
      ) {
        throw invalidUserToken();
      }
      const taken = await tx.user.findUnique({
        where: { email: consumed.email },
        select: { id: true },
      });
      if (taken) {
        throw new ConflictException({
          code: 'EMAIL_ALREADY_REGISTERED',
          message: 'An account with this email already exists',
        });
      }
      await retirePendingInvitations(tx, consumed.email);
      await tx.user.update({
        where: { id: user.id },
        data: { email: consumed.email, emailVerifiedAt: new Date() },
      });
      // Every emailed link belongs to the old address or the old request.
      await this.userTokens.revokeAll(tx, user.id);
      await this.audit.record(
        {
          companyId: user.companyId,
          actorUserId: user.id,
          actorType: AuditActorType.USER,
          action: 'auth.email_changed',
          entityType: 'User',
          entityId: user.id,
          metadata: { from: user.email, to: consumed.email },
        },
        tx,
      );
      return { userId: user.id, oldEmail: user.email, email: consumed.email };
    });
    this.notifier.notify(result.userId, 'email_changed', {
      to: result.oldEmail,
      newEmail: result.email,
    });
    return { email: result.email };
  }
}

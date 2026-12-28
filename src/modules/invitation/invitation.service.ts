import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuditActorType, InvitationStatus, Prisma, Role } from '@prisma/client';
import type { AuthUser } from '../../common/app-request';
import { BackgroundTasks } from '../../common/background/background-tasks.service';
import { randomToken, sha256 } from '../../common/crypto';
import { lockCompanyRow } from '../../common/locks';
import { Page, pageArgs, toPage } from '../../common/pagination';
import type { EnvVars } from '../../config/env.validation';
import { PrismaService, PrismaTx } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AuthResult, toAuthUserView } from '../auth/auth.types';
import { PasswordService } from '../auth/password.service';
import { TokenService } from '../auth/token.service';
import { EntitlementsService } from '../entitlements/entitlements.service';
import { MailService } from '../mail/mail.service';
import { invitationEmail } from '../mail/mail.templates';
import { toRole } from '../user/validation/user.schemas';
import { retirePendingInvitations } from './retire-invitations';
import type {
  AcceptInvitationInput,
  CreateInvitationInput,
  ListInvitationsQuery,
} from './validation/invitation.schemas';

/** One email per invitation per minute. */
const RESEND_COOLDOWN_MS = 60_000;
/** Invitation emails (new + resent) per company per rolling 24 hours. */
export const MAX_INVITATION_EMAILS_PER_DAY = 100;

const invitationSelect = {
  id: true,
  email: true,
  name: true,
  role: true,
  status: true,
  expiresAt: true,
  acceptedAt: true,
  createdAt: true,
  invitedBy: { select: { id: true, name: true, email: true } },
} satisfies Prisma.InvitationSelect;

type InvitationRow = Prisma.InvitationGetPayload<{
  select: typeof invitationSelect;
}>;

export type InvitationState = 'PENDING' | 'EXPIRED' | 'ACCEPTED' | 'REVOKED';

export interface InvitationView extends Omit<InvitationRow, 'status'> {
  /** PENDING past its expiry is reported as EXPIRED. */
  status: InvitationState;
}

export interface InvitationPreview {
  email: string;
  name: string | null;
  role: Role;
  companyName: string;
  invitedByName: string | null;
  expiresAt: Date;
}

function toView(row: InvitationRow, now = new Date()): InvitationView {
  const expired =
    row.status === InvitationStatus.PENDING && row.expiresAt <= now;
  return { ...row, status: expired ? 'EXPIRED' : row.status };
}

/**
 * Team invitations: an ADMIN invites by email, the invitee opens the emailed link and
 * chooses their own password. A pending invitation holds a seat (maxUsers) until it is
 * accepted, revoked or expires. Only a SHA-256 hash of the link token is stored.
 */
@Injectable()
export class InvitationService {
  private readonly ttlDays: number;
  private readonly frontendUrl: string;
  private readonly appName: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly entitlements: EntitlementsService,
    private readonly passwords: PasswordService,
    private readonly sessions: TokenService,
    private readonly audit: AuditService,
    private readonly mail: MailService,
    private readonly background: BackgroundTasks,
    config: ConfigService<EnvVars, true>,
  ) {
    this.ttlDays = config.get('INVITATION_TTL_DAYS', { infer: true });
    this.frontendUrl = config
      .get('FRONTEND_URL', { infer: true })
      .replace(/\/+$/, '');
    this.appName = config.get('APP_NAME', { infer: true });
  }

  // ------------------------------------------------------------------- admin

  async create(
    actor: AuthUser,
    input: CreateInvitationInput,
  ): Promise<InvitationView> {
    const { invitation, token } = await this.prisma.$transaction(async (tx) => {
      // The company lock serialises invitations, direct adds and acceptances, so the
      // duplicate and seat checks below can't be raced.
      await lockCompanyRow(tx, actor.companyId);
      await this.assertEmailFree(tx, input.email);
      await this.assertDailySendsLeft(tx, actor.companyId);

      const now = new Date();
      const existing = await tx.invitation.findFirst({
        where: {
          companyId: actor.companyId,
          email: input.email,
          status: InvitationStatus.PENDING,
        },
        select: { id: true, expiresAt: true },
      });
      if (existing && existing.expiresAt > now) {
        throw new ConflictException({
          code: 'INVITATION_ALREADY_PENDING',
          message:
            'This person already has a pending invitation; resend it instead',
          details: { invitationId: existing.id },
        });
      }
      if (existing) {
        // An expired leftover: retire it so there is one live invitation per person.
        await tx.invitation.update({
          where: { id: existing.id },
          data: { status: InvitationStatus.REVOKED },
        });
      }

      await this.entitlements.assertSeatAvailable(
        actor.companyId,
        tx,
        'reserve',
      );

      const token = randomToken(32);
      const invitation = await tx.invitation.create({
        data: {
          companyId: actor.companyId,
          email: input.email,
          name: input.name ?? null,
          role: toRole(input.role),
          tokenHash: sha256(token),
          expiresAt: this.expiry(now),
          invitedById: actor.id,
        },
        select: invitationSelect,
      });
      await this.audit.record(
        {
          companyId: actor.companyId,
          actorUserId: actor.id,
          actorType: AuditActorType.USER,
          action: 'invitation.created',
          entityType: 'Invitation',
          entityId: invitation.id,
          metadata: { email: invitation.email, role: invitation.role },
        },
        tx,
      );
      return { invitation, token };
    });
    this.sendEmail(invitation.id, token);
    return toView(invitation);
  }

  async list(
    actor: AuthUser,
    query: ListInvitationsQuery,
  ): Promise<Page<InvitationView>> {
    const now = new Date();
    const stateFilter: Prisma.InvitationWhereInput =
      query.status === 'pending'
        ? { status: InvitationStatus.PENDING, expiresAt: { gt: now } }
        : query.status === 'expired'
          ? { status: InvitationStatus.PENDING, expiresAt: { lte: now } }
          : query.status === 'accepted'
            ? { status: InvitationStatus.ACCEPTED }
            : query.status === 'revoked'
              ? { status: InvitationStatus.REVOKED }
              : {};
    const rows = await this.prisma.invitation.findMany({
      where: { companyId: actor.companyId, ...stateFilter },
      select: invitationSelect,
      ...pageArgs(query),
    });
    const page = toPage(rows, query.limit);
    return { ...page, data: page.data.map((row) => toView(row, now)) };
  }

  /** New link and a fresh expiry; the previous link stops working. */
  async resend(actor: AuthUser, id: string): Promise<InvitationView> {
    const { invitation, token } = await this.prisma.$transaction(async (tx) => {
      await lockCompanyRow(tx, actor.companyId);
      const current = await this.findPending(tx, actor, id);
      await this.assertEmailFree(tx, current.email);
      const wait =
        RESEND_COOLDOWN_MS - (Date.now() - current.lastSentAt.getTime());
      if (wait > 0) {
        throw new HttpException(
          {
            code: 'INVITATION_RESEND_TOO_SOON',
            message: 'This invitation was just sent; try again in a minute',
            details: { retryAfterSeconds: Math.ceil(wait / 1000) },
          },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
      await this.assertDailySendsLeft(tx, actor.companyId);
      if (current.expiresAt <= new Date()) {
        // An expired invitation held no seat; reviving it takes one again.
        await this.entitlements.assertSeatAvailable(
          actor.companyId,
          tx,
          'reserve',
        );
      }
      const token = randomToken(32);
      const invitation = await tx.invitation.update({
        where: { id: current.id },
        data: {
          tokenHash: sha256(token),
          expiresAt: this.expiry(new Date()),
          lastSentAt: new Date(),
        },
        select: invitationSelect,
      });
      await this.audit.record(
        {
          companyId: actor.companyId,
          actorUserId: actor.id,
          actorType: AuditActorType.USER,
          action: 'invitation.resent',
          entityType: 'Invitation',
          entityId: invitation.id,
        },
        tx,
      );
      return { invitation, token };
    });
    this.sendEmail(invitation.id, token);
    return toView(invitation);
  }

  async revoke(actor: AuthUser, id: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await lockCompanyRow(tx, actor.companyId);
      const current = await this.findPending(tx, actor, id);
      await tx.invitation.update({
        where: { id: current.id },
        data: { status: InvitationStatus.REVOKED },
      });
      await this.audit.record(
        {
          companyId: actor.companyId,
          actorUserId: actor.id,
          actorType: AuditActorType.USER,
          action: 'invitation.revoked',
          entityType: 'Invitation',
          entityId: current.id,
          metadata: { email: current.email },
        },
        tx,
      );
    });
  }

  // ------------------------------------------------------------------ public

  /** What the accept page shows. Unknown, used, revoked and expired links look alike. */
  async preview(token: string): Promise<InvitationPreview> {
    const invitation = await this.prisma.invitation.findUnique({
      where: { tokenHash: sha256(token) },
      select: {
        email: true,
        name: true,
        role: true,
        status: true,
        expiresAt: true,
        company: { select: { name: true, deletedAt: true } },
        invitedBy: { select: { name: true } },
      },
    });
    if (
      !invitation ||
      invitation.status !== InvitationStatus.PENDING ||
      invitation.expiresAt <= new Date() ||
      invitation.company.deletedAt
    ) {
      throw invalidInvitation();
    }
    return {
      email: invitation.email,
      name: invitation.name,
      role: invitation.role,
      companyName: invitation.company.name,
      invitedByName: invitation.invitedBy?.name ?? null,
      expiresAt: invitation.expiresAt,
    };
  }

  /**
   * Creates the account (email already proven by the link), signs the new user in and
   * marks the invitation accepted, all in one transaction.
   */
  async accept(input: AcceptInvitationInput): Promise<AuthResult> {
    const passwordHash = await this.passwords.hash(input.password);
    return this.prisma.$transaction(async (tx) => {
      const found = await tx.invitation.findUnique({
        where: { tokenHash: sha256(input.token) },
        select: { id: true, companyId: true },
      });
      if (!found) throw invalidInvitation();
      await lockCompanyRow(tx, found.companyId);

      // Conditional claim: of two concurrent acceptances only one can win.
      const now = new Date();
      const { count } = await tx.invitation.updateMany({
        where: {
          id: found.id,
          // Bound to THIS token: a resend that committed while we waited for the
          // company lock replaced it, and the old link must stop working.
          tokenHash: sha256(input.token),
          status: InvitationStatus.PENDING,
          expiresAt: { gt: now },
        },
        data: { status: InvitationStatus.ACCEPTED, acceptedAt: now },
      });
      if (count !== 1) throw invalidInvitation();

      const invitation = await tx.invitation.findUniqueOrThrow({
        where: { id: found.id },
        select: {
          email: true,
          role: true,
          companyId: true,
          company: { select: { deletedAt: true } },
        },
      });
      if (invitation.company.deletedAt) throw invalidInvitation();
      await this.assertEmailFree(tx, invitation.email);
      // Invitations for the same address in other companies are now moot.
      await retirePendingInvitations(tx, invitation.email);
      await this.entitlements.assertSeatAvailable(
        invitation.companyId,
        tx,
        'occupy',
      );

      const user = await tx.user.create({
        data: {
          email: invitation.email,
          name: input.name,
          password: passwordHash,
          role: invitation.role,
          companyId: invitation.companyId,
          emailVerifiedAt: now,
        },
        select: {
          id: true,
          email: true,
          name: true,
          role: true,
          companyId: true,
        },
      });
      await tx.invitation.update({
        where: { id: found.id },
        data: { acceptedUserId: user.id },
      });
      await this.audit.record(
        {
          companyId: invitation.companyId,
          actorUserId: user.id,
          actorType: AuditActorType.USER,
          action: 'invitation.accepted',
          entityType: 'Invitation',
          entityId: found.id,
          metadata: { userId: user.id, role: user.role },
        },
        tx,
      );
      const tokens = await this.sessions.issue(user, tx);
      return { ...tokens, user: toAuthUserView(user) };
    });
  }

  // ----------------------------------------------------------------- helpers

  private expiry(from: Date): Date {
    return new Date(from.getTime() + this.ttlDays * 86_400_000);
  }

  private async findPending(tx: PrismaTx, actor: AuthUser, id: string) {
    const invitation = await tx.invitation.findFirst({
      where: { id, companyId: actor.companyId },
      select: {
        id: true,
        email: true,
        status: true,
        expiresAt: true,
        lastSentAt: true,
      },
    });
    if (!invitation) {
      throw new NotFoundException({
        code: 'INVITATION_NOT_FOUND',
        message: 'Invitation not found',
      });
    }
    if (invitation.status !== InvitationStatus.PENDING) {
      throw new ConflictException({
        code: 'INVITATION_NOT_PENDING',
        message: `This invitation was already ${invitation.status.toLowerCase()}`,
      });
    }
    return invitation;
  }

  /** Caps invitation emails (new + resent) per company per day, against spam. */
  private async assertDailySendsLeft(
    tx: PrismaTx,
    companyId: string,
  ): Promise<void> {
    const sent = await tx.auditLog.count({
      where: {
        companyId,
        action: { in: ['invitation.created', 'invitation.resent'] },
        createdAt: { gt: new Date(Date.now() - 86_400_000) },
      },
    });
    if (sent >= MAX_INVITATION_EMAILS_PER_DAY) {
      throw new HttpException(
        {
          code: 'INVITATION_DAILY_LIMIT',
          message: `At most ${MAX_INVITATION_EMAILS_PER_DAY} invitation emails per day`,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  /** Emails are globally unique: a person belongs to one company. */
  private async assertEmailFree(tx: PrismaTx, email: string): Promise<void> {
    const user = await tx.user.findUnique({
      where: { email },
      select: { id: true },
    });
    if (user) {
      throw new ConflictException({
        code: 'EMAIL_ALREADY_REGISTERED',
        message: 'An account with this email already exists',
      });
    }
  }

  private sendEmail(invitationId: string, token: string): void {
    this.background.run('invitation-email', async () => {
      const invitation = await this.prisma.invitation.findUnique({
        where: { id: invitationId },
        select: {
          email: true,
          name: true,
          role: true,
          status: true,
          tokenHash: true,
          company: { select: { name: true } },
          invitedBy: { select: { name: true } },
        },
      });
      // Skip if it was revoked, accepted or re-sent (new token) in the meantime.
      if (
        !invitation ||
        invitation.status !== InvitationStatus.PENDING ||
        invitation.tokenHash !== sha256(token)
      ) {
        return;
      }
      await this.mail.send({
        to: invitation.email,
        ...invitationEmail({
          appName: this.appName,
          companyName: invitation.company.name,
          inviterName: invitation.invitedBy?.name ?? null,
          inviteeName: invitation.name,
          role: invitation.role === Role.ADMIN ? 'ADMIN' : 'USER',
          link: `${this.frontendUrl}/accept-invitation?token=${token}`,
          ttlDays: this.ttlDays,
        }),
      });
    });
  }
}

function invalidInvitation() {
  return new BadRequestException({
    code: 'INVALID_OR_EXPIRED_INVITATION',
    message:
      'This invitation link is invalid, was already used, or has expired. Ask your administrator for a new one.',
  });
}

import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuditActorType, Prisma, Role, UserTokenPurpose } from '@prisma/client';
import type { AuthUser } from '../../common/app-request';
import { lockCompanyRow } from '../../common/locks';
import { Page, pageArgs, toPage } from '../../common/pagination';
import { PrismaService, PrismaTx } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { EmailVerificationService } from '../auth/email-verification.service';
import { MfaService, mfaNotEnabled } from '../auth/mfa/mfa.service';
import { PasswordService } from '../auth/password.service';
import { SecurityNotifier } from '../auth/security-notifier.service';
import { TokenService } from '../auth/token.service';
import { UserTokenService } from '../auth/user-token.service';
import { EntitlementsService } from '../entitlements/entitlements.service';
import { retirePendingInvitations } from '../invitation/retire-invitations';
import {
  CreateUserInput,
  ListUsersQuery,
  toRole,
  UpdateUserInput,
} from './validation/user.schemas';

export const publicUserSelect = {
  id: true,
  email: true,
  name: true,
  role: true,
  companyId: true,
  emailVerifiedAt: true,
  mfaEnabledAt: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.UserSelect;

export type PublicUser = Prisma.UserGetPayload<{
  select: typeof publicUserSelect;
}>;

/**
 * Company user management. Every query is scoped to the caller's company, so a user
 * id from another tenant is indistinguishable from a non-existent one (404).
 */
@Injectable()
export class UserService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    private readonly tokens: TokenService,
    private readonly entitlements: EntitlementsService,
    private readonly audit: AuditService,
    private readonly emailVerification: EmailVerificationService,
    private readonly mfa: MfaService,
    private readonly userTokens: UserTokenService,
    private readonly notifier: SecurityNotifier,
  ) {}

  async list(
    actor: AuthUser,
    query: ListUsersQuery,
  ): Promise<Page<PublicUser>> {
    const rows = await this.prisma.user.findMany({
      where: { companyId: actor.companyId },
      select: publicUserSelect,
      ...pageArgs(query),
    });
    return toPage(rows, query.limit);
  }

  async get(actor: AuthUser, id: string): Promise<PublicUser> {
    const user = await this.prisma.user.findFirst({
      where: { id, companyId: actor.companyId },
      select: publicUserSelect,
    });
    if (!user) throw userNotFound();
    return user;
  }

  async create(actor: AuthUser, input: CreateUserInput): Promise<PublicUser> {
    const passwordHash = await this.passwords.hash(input.password);
    const created = await this.prisma.$transaction(async (tx) => {
      // Lock first, then retire this person's own pending invitations (their seat
      // becomes this user's), then check seats: other pending invitations hold seats.
      await lockCompanyRow(tx, actor.companyId);
      await retirePendingInvitations(tx, input.email);
      await this.entitlements.assertSeatAvailable(
        actor.companyId,
        tx,
        'reserve',
      );
      const user = await tx.user.create({
        data: {
          name: input.name,
          email: input.email,
          password: passwordHash,
          role: toRole(input.role),
          companyId: actor.companyId,
        },
        select: publicUserSelect,
      });
      await this.audit.record(
        {
          companyId: actor.companyId,
          actorUserId: actor.id,
          actorType: AuditActorType.USER,
          action: 'user.created',
          entityType: 'User',
          entityId: user.id,
          metadata: { role: user.role },
        },
        tx,
      );
      return user;
    });
    this.emailVerification.sendLink(created.id, 'invited');
    return created;
  }

  async update(
    actor: AuthUser,
    id: string,
    input: UpdateUserInput,
  ): Promise<PublicUser> {
    const passwordHash = input.password
      ? await this.passwords.hash(input.password)
      : undefined;

    let emailChanged = false;
    let previousEmail = '';
    const updated = await this.prisma.$transaction(async (tx) => {
      const target = await this.findTargetForChange(actor, id, tx);
      const newRole = input.role ? toRole(input.role) : undefined;
      emailChanged = input.email !== undefined && input.email !== target.email;
      previousEmail = target.email;
      if (emailChanged && input.email) {
        await retirePendingInvitations(tx, input.email);
      }

      // Admins cannot demote or delete themselves, so the acting admin always remains:
      // a company can never be left without an admin through this API.
      if (newRole && newRole !== target.role && target.id === actor.id) {
        throw new BadRequestException({
          code: 'CANNOT_CHANGE_OWN_ROLE',
          message: 'You cannot change your own role',
        });
      }

      const user = await tx.user.update({
        where: { id: target.id },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          // A new address has to be confirmed again.
          ...(emailChanged
            ? { email: input.email, emailVerifiedAt: null }
            : {}),
          ...(passwordHash ? { password: passwordHash } : {}),
          ...(newRole ? { role: newRole } : {}),
        },
        select: publicUserSelect,
      });

      if (passwordHash) await this.tokens.revokeAllForUser(target.id, tx);
      // Emailed links belong to the old address / old password: void them all
      // (an A -> B -> A change must not revive a link sent to A earlier).
      if (emailChanged) await this.userTokens.revokeAll(tx, target.id);
      else if (passwordHash) {
        await this.userTokens.revokeAll(
          tx,
          target.id,
          UserTokenPurpose.PASSWORD_RESET,
        );
      }

      await this.audit.record(
        {
          companyId: actor.companyId,
          actorUserId: actor.id,
          actorType: AuditActorType.USER,
          action: 'user.updated',
          entityType: 'User',
          entityId: target.id,
          metadata: {
            fields: Object.keys(input).filter((k) => k !== 'password'),
            passwordChanged: !!passwordHash,
            ...(newRole && newRole !== target.role
              ? { roleFrom: target.role, roleTo: newRole }
              : {}),
          },
        },
        tx,
      );
      return user;
    });
    if (emailChanged) {
      this.emailVerification.sendLink(updated.id, 'changed');
      this.notifier.notify(updated.id, 'email_changed', {
        to: previousEmail,
        newEmail: updated.email,
      });
    }
    if (passwordHash) this.notifier.notify(updated.id, 'password_set_by_admin');
    return updated;
  }

  /**
   * Removes a member's two-factor authentication (lost phone and recovery codes) and
   * signs them out. Admins reset their own through /auth/mfa/disable instead.
   */
  async resetMfa(actor: AuthUser, id: string): Promise<void> {
    if (id === actor.id) {
      throw new BadRequestException({
        code: 'CANNOT_RESET_OWN_MFA',
        message:
          'Use POST /auth/mfa/disable to turn off your own two-factor authentication',
      });
    }
    await this.prisma.$transaction(async (tx) => {
      const target = await this.findTargetForChange(actor, id, tx);
      const { mfaEnabledAt } = await tx.user.findUniqueOrThrow({
        where: { id: target.id },
        select: { mfaEnabledAt: true },
      });
      if (!mfaEnabledAt) throw mfaNotEnabled();
      // You can't remove a protection you don't use yourself: a stolen, password-only
      // admin session must not be able to strip a colleague's second factor.
      if (!actor.mfaEnabled) {
        throw new ForbiddenException({
          code: 'MFA_REQUIRED_FOR_ACTION',
          message:
            "Turn on two-factor authentication for your own account before resetting someone else's",
        });
      }
      await this.mfa.clearForUser(tx, target.id);
      await this.tokens.revokeAllForUser(target.id, tx);
      await this.audit.record(
        {
          companyId: actor.companyId,
          actorUserId: actor.id,
          actorType: AuditActorType.USER,
          action: 'user.mfa_reset',
          entityType: 'User',
          entityId: target.id,
        },
        tx,
      );
    });
    this.notifier.notify(id, 'mfa_reset_by_admin');
  }

  async remove(actor: AuthUser, id: string): Promise<void> {
    if (id === actor.id) {
      throw new BadRequestException({
        code: 'CANNOT_DELETE_SELF',
        message: 'You cannot delete your own account',
      });
    }
    await this.prisma.$transaction(async (tx) => {
      const target = await this.findTargetForChange(actor, id, tx);
      await tx.user.delete({ where: { id: target.id } });
      await this.audit.record(
        {
          companyId: actor.companyId,
          actorUserId: actor.id,
          actorType: AuditActorType.USER,
          action: 'user.deleted',
          entityType: 'User',
          entityId: target.id,
          metadata: { email: target.email, role: target.role },
        },
        tx,
      );
    });
  }

  private async findTargetForChange(actor: AuthUser, id: string, tx: PrismaTx) {
    const target = await tx.user.findFirst({
      where: { id, companyId: actor.companyId },
      select: { id: true, email: true, role: true },
    });
    if (!target) throw userNotFound();
    if (target.role === Role.SUPER_ADMIN && actor.role !== Role.SUPER_ADMIN) {
      throw new ForbiddenException({
        code: 'PROTECTED_ACCOUNT',
        message: 'Platform administrator accounts cannot be modified here',
      });
    }
    return target;
  }
}

function userNotFound() {
  return new NotFoundException({
    code: 'USER_NOT_FOUND',
    message: 'User not found',
  });
}

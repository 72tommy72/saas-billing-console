import {
  ForbiddenException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { AuditActorType, Role, UserTokenPurpose } from '@prisma/client';
import type { AuthUser } from '../../common/app-request';
import { maskEmail } from '../../common/crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { retirePendingInvitations } from '../invitation/retire-invitations';
import { AuthResult, LoginResult, toAuthUserView } from './auth.types';
import { EmailVerificationService } from './email-verification.service';
import { MfaService } from './mfa/mfa.service';
import { PasswordService } from './password.service';
import { SecurityNotifier } from './security-notifier.service';
import { TokenPair, TokenService } from './token.service';
import { UserTokenService } from './user-token.service';
import type {
  ChangePasswordInput,
  LoginInput,
  RegisterInput,
} from './validation/auth.schemas';

export type { AuthResult, LoginResult } from './auth.types';

const userSelect = {
  id: true,
  email: true,
  name: true,
  role: true,
  companyId: true,
  createdAt: true,
  updatedAt: true,
} as const;

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    private readonly tokens: TokenService,
    private readonly userTokens: UserTokenService,
    private readonly mfa: MfaService,
    private readonly emailVerification: EmailVerificationService,
    private readonly notifier: SecurityNotifier,
    private readonly audit: AuditService,
  ) {}

  /**
   * Creates a new tenant (company) and its first ADMIN user in one transaction, then
   * emails a verification link.
   */
  async register(input: RegisterInput): Promise<AuthResult> {
    const passwordHash = await this.passwords.hash(input.password);
    const result = await this.prisma.$transaction(async (tx) => {
      await retirePendingInvitations(tx, input.email);
      const company = await tx.company.create({
        data: {
          name: input.companyName,
          email: input.companyEmail ?? input.email,
        },
      });
      const user = await tx.user.create({
        data: {
          email: input.email,
          password: passwordHash,
          name: input.name,
          role: Role.ADMIN,
          companyId: company.id,
        },
        select: userSelect,
      });
      await this.audit.record(
        {
          companyId: company.id,
          actorUserId: user.id,
          actorType: AuditActorType.USER,
          action: 'company.registered',
          entityType: 'Company',
          entityId: company.id,
        },
        tx,
      );
      const tokens = await this.tokens.issue(user, tx);
      return { ...tokens, user: toAuthUserView(user) };
    });
    this.emailVerification.sendLink(result.user.id, 'welcome');
    return result;
  }

  /**
   * Email + password. Accounts with two-factor authentication get a short-lived
   * challenge instead of tokens (completed by POST /auth/login/mfa).
   */
  async login(input: LoginInput): Promise<LoginResult> {
    const user = await this.prisma.user.findUnique({
      where: { email: input.email },
      omit: { password: false },
      include: { company: { select: { deletedAt: true } } },
    });
    const valid = await this.passwords.verify(input.password, user?.password);
    if (!user || !valid) {
      this.logger.warn({
        msg: 'failed login attempt',
        email: maskEmail(input.email),
      });
      throw new UnauthorizedException({
        code: 'INVALID_CREDENTIALS',
        message: 'Invalid email or password',
      });
    }
    if (user.company.deletedAt) {
      throw new ForbiddenException({
        code: 'ACCOUNT_DEACTIVATED',
        message: 'This company account has been deactivated',
      });
    }
    if (user.mfaEnabledAt) return this.mfa.createChallenge(user);
    const tokens = await this.tokens.issue(user);
    return { ...tokens, user: toAuthUserView(user) };
  }

  completeMfaLogin(mfaToken: string, code: string): Promise<AuthResult> {
    return this.mfa.completeLogin(mfaToken, code);
  }

  refresh(refreshToken: string): Promise<TokenPair> {
    return this.tokens.rotate(refreshToken);
  }

  logout(user: AuthUser, refreshToken: string): Promise<void> {
    return this.tokens.revoke(user.id, refreshToken);
  }

  async updateProfile(user: AuthUser, input: { name: string }) {
    await this.prisma.user.update({
      where: { id: user.id },
      data: { name: input.name },
    });
    return this.me(user);
  }

  logoutOthers(user: AuthUser, refreshToken: string): Promise<TokenPair> {
    return this.tokens.revokeOthers(user, refreshToken);
  }

  async me(user: AuthUser) {
    const { emailVerifiedAt, mfaEnabledAt, ...rest } =
      await this.prisma.user.findUniqueOrThrow({
        where: { id: user.id },
        select: {
          ...userSelect,
          emailVerifiedAt: true,
          mfaEnabledAt: true,
          company: { select: { id: true, name: true, email: true } },
        },
      });
    return {
      ...rest,
      emailVerified: emailVerifiedAt !== null,
      emailVerifiedAt,
      mfaEnabled: mfaEnabledAt !== null,
    };
  }

  /** Changing the password signs the user out everywhere. */
  async changePassword(
    user: AuthUser,
    input: ChangePasswordInput,
  ): Promise<void> {
    const stored = await this.prisma.user.findUniqueOrThrow({
      where: { id: user.id },
      omit: { password: false },
    });
    if (
      !(await this.passwords.verify(input.currentPassword, stored.password))
    ) {
      throw new UnauthorizedException({
        code: 'INVALID_CREDENTIALS',
        message: 'Current password is incorrect',
      });
    }
    const hash = await this.passwords.hash(input.newPassword);
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: user.id },
        data: { password: hash },
      });
      await this.tokens.revokeAllForUser(user.id, tx);
      // A reset link requested earlier must not undo this change.
      await this.userTokens.revokeAll(
        tx,
        user.id,
        UserTokenPurpose.PASSWORD_RESET,
      );
      await this.audit.record(
        {
          companyId: user.companyId,
          actorUserId: user.id,
          actorType: AuditActorType.USER,
          action: 'auth.password_changed',
          entityType: 'User',
          entityId: user.id,
        },
        tx,
      );
    });
    this.notifier.notify(user.id, 'password_changed');
  }
}

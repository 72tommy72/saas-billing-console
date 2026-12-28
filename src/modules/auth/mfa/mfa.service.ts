import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { AuditActorType, Role } from '@prisma/client';
import { randomBytes } from 'node:crypto';
import type { AuthUser } from '../../../common/app-request';
import { sha256 } from '../../../common/crypto';
import { lockUserRow } from '../../../common/locks';
import { KeyedHasher, SecretBox } from '../../../common/secret-box';
import type { EnvVars } from '../../../config/env.validation';
import { PrismaService, PrismaTx } from '../../../prisma/prisma.service';
import { AuditService } from '../../audit/audit.service';
import { AuthResult, MfaChallenge, toAuthUserView } from '../auth.types';
import { PasswordService } from '../password.service';
import { SecurityNotifier } from '../security-notifier.service';
import { TokenPair, TokenService } from '../token.service';
import {
  base32Decode,
  base32Encode,
  generateRecoveryCode,
  looksLikeRecoveryCode,
  normalizeRecoveryCode,
  otpauthUrl,
  verifyTotp,
} from './totp';

export const RECOVERY_CODE_COUNT = 10;
export const MAX_FAILED_MFA_ATTEMPTS = 5;
export const MFA_LOCK_MINUTES = 15;
const CHALLENGE_TTL_SECONDS = 300;

interface MfaChallengePayload {
  sub: string;
  typ: 'mfa';
  /** Fingerprint of the password hash: a password reset voids pending challenges. */
  pwf: string;
}

/** Everything needed to check a second factor for one user, under its row lock. */
const mfaStateSelect = {
  id: true,
  companyId: true,
  mfaSecret: true,
  mfaEnabledAt: true,
  mfaLastUsedStep: true,
  mfaRecoveryCodes: true,
  mfaFailedAttempts: true,
  mfaLockedUntil: true,
} as const;

interface MfaState {
  id: string;
  companyId: string;
  mfaSecret: string | null;
  mfaEnabledAt: Date | null;
  mfaLastUsedStep: number | null;
  mfaRecoveryCodes: string[];
  mfaFailedAttempts: number;
  mfaLockedUntil: Date | null;
}

type FactorCheck =
  | { kind: 'totp'; step: number }
  | { kind: 'recovery'; remaining: string[] };

/**
 * Errors are returned from transactions instead of thrown, so that the failed-attempt
 * counter (written in the same transaction) still commits.
 */
type Outcome<T> = { error: HttpException } | { value: T };

const passwordFingerprint = (passwordHash: string) =>
  sha256(passwordHash).slice(0, 16);

/**
 * Two-factor authentication with authenticator-app codes (TOTP) and one-time recovery
 * codes. Secrets are encrypted at rest and recovery codes are stored as keyed hashes;
 * a code is never accepted twice; five wrong codes on ANY route that checks a second
 * factor lock it for 15 minutes.
 */
@Injectable()
export class MfaService {
  private readonly box: SecretBox;
  private readonly recoveryHasher: KeyedHasher;
  private readonly issuer: string;
  readonly superAdminRequired: boolean;

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly passwords: PasswordService,
    private readonly sessions: TokenService,
    private readonly audit: AuditService,
    private readonly notifier: SecurityNotifier,
    config: ConfigService<EnvVars, true>,
  ) {
    const key = config.get('MFA_ENCRYPTION_KEY', { infer: true });
    this.box = new SecretBox(key, 'mfa-totp-secret');
    this.recoveryHasher = new KeyedHasher(key, 'mfa-recovery-code');
    this.issuer = config.get('APP_NAME', { infer: true });
    this.superAdminRequired = config.get('REQUIRE_SUPER_ADMIN_MFA', {
      infer: true,
    });
  }

  // ---------------------------------------------------------------- enrolment

  /** Step 1: a new secret for the authenticator app. Not active until confirmed. */
  async setup(
    actor: AuthUser,
  ): Promise<{ secret: string; otpauthUrl: string }> {
    const { email } = await this.prisma.user.findUniqueOrThrow({
      where: { id: actor.id },
      select: { email: true },
    });
    const secret = base32Encode(randomBytes(20));
    // Conditional write: never replaces the secret of an already-enabled factor,
    // even if an `enable` commits between the check and the write.
    const { count } = await this.prisma.user.updateMany({
      where: { id: actor.id, mfaEnabledAt: null },
      data: { mfaSecret: this.box.seal(secret), mfaLastUsedStep: null },
    });
    if (count !== 1) throw mfaAlreadyEnabled();
    return {
      secret,
      otpauthUrl: otpauthUrl({ issuer: this.issuer, account: email, secret }),
    };
  }

  /**
   * Step 2: confirm with the password and a code from the app. Every other session is
   * signed out (it was created without the second factor) and a fresh token pair is
   * returned. The password requirement stops a stolen access token from locking the
   * owner out by enrolling the thief's authenticator.
   */
  async enable(
    actor: AuthUser,
    input: { password: string; code: string },
  ): Promise<{ recoveryCodes: string[] } & TokenPair> {
    const result = await this.prisma.$transaction(async (tx) => {
      await lockUserRow(tx, actor.id);
      const user = await tx.user.findUniqueOrThrow({
        where: { id: actor.id },
        select: { ...mfaStateSelect, role: true, password: true },
      });
      if (user.mfaEnabledAt) throw mfaAlreadyEnabled();
      await this.assertPassword(input.password, user.password);
      if (!user.mfaSecret) {
        throw new BadRequestException({
          code: 'MFA_SETUP_REQUIRED',
          message: 'Start with POST /auth/mfa/setup',
        });
      }
      const step = verifyTotp(this.secretOf(user.mfaSecret), input.code.trim());
      if (step === null) throw invalidCode(HttpStatus.BAD_REQUEST);

      const recoveryCodes = newRecoveryCodes();
      await tx.user.update({
        where: { id: actor.id },
        data: {
          mfaEnabledAt: new Date(),
          mfaLastUsedStep: step,
          mfaRecoveryCodes: recoveryCodes.map((c) => this.hashRecoveryCode(c)),
          mfaFailedAttempts: 0,
          mfaLockedUntil: null,
        },
      });
      await this.sessions.revokeAllForUser(actor.id, tx);
      const tokens = await this.sessions.issue(
        { id: actor.id, companyId: user.companyId, role: user.role },
        tx,
      );
      await this.recordAudit(tx, actor, 'auth.mfa_enabled');
      return { recoveryCodes, ...tokens };
    });
    this.notifier.notify(actor.id, 'mfa_enabled');
    return result;
  }

  /** Requires the password and a current code (or a recovery code). */
  async disable(
    actor: AuthUser,
    input: { password: string; code: string },
  ): Promise<void> {
    if (actor.role === Role.SUPER_ADMIN && this.superAdminRequired) {
      throw new ForbiddenException({
        code: 'MFA_REQUIRED_FOR_ROLE',
        message:
          'Platform administrators cannot turn off two-factor authentication',
      });
    }
    const outcome = await this.prisma.$transaction(
      async (tx): Promise<Outcome<true>> => {
        await lockUserRow(tx, actor.id);
        const user = await tx.user.findUniqueOrThrow({
          where: { id: actor.id },
          select: { ...mfaStateSelect, password: true },
        });
        if (!user.mfaEnabledAt) return { error: mfaNotEnabled() };
        await this.assertPassword(input.password, user.password);
        const attempt = await this.attempt(tx, user, input.code, {
          allowRecovery: true,
          failureStatus: HttpStatus.BAD_REQUEST,
        });
        if ('error' in attempt) return attempt;
        await tx.user.update({ where: { id: actor.id }, data: clearedMfa() });
        await this.recordAudit(tx, actor, 'auth.mfa_disabled');
        return { value: true };
      },
    );
    if ('error' in outcome) throw outcome.error;
    this.notifier.notify(actor.id, 'mfa_disabled');
  }

  /** Replaces every recovery code. Requires an authenticator code, not a recovery code. */
  async regenerateRecoveryCodes(
    actor: AuthUser,
    code: string,
  ): Promise<{ recoveryCodes: string[] }> {
    const outcome = await this.prisma.$transaction(
      async (tx): Promise<Outcome<string[]>> => {
        await lockUserRow(tx, actor.id);
        const user = await tx.user.findUniqueOrThrow({
          where: { id: actor.id },
          select: mfaStateSelect,
        });
        if (!user.mfaEnabledAt) return { error: mfaNotEnabled() };
        const attempt = await this.attempt(tx, user, code, {
          allowRecovery: false,
          failureStatus: HttpStatus.BAD_REQUEST,
        });
        if ('error' in attempt) return attempt;
        const recoveryCodes = newRecoveryCodes();
        await tx.user.update({
          where: { id: actor.id },
          data: {
            mfaRecoveryCodes: recoveryCodes.map((c) =>
              this.hashRecoveryCode(c),
            ),
          },
        });
        await this.recordAudit(
          tx,
          actor,
          'auth.mfa_recovery_codes_regenerated',
        );
        return { value: recoveryCodes };
      },
    );
    if ('error' in outcome) throw outcome.error;
    this.notifier.notify(actor.id, 'recovery_codes_regenerated');
    return { recoveryCodes: outcome.value };
  }

  /** Removes a user's second factor (admin reset / operator script). No audit here. */
  async clearForUser(tx: PrismaTx, userId: string): Promise<void> {
    await tx.user.update({ where: { id: userId }, data: clearedMfa() });
  }

  // ------------------------------------------------------------------ sign-in

  async createChallenge(user: {
    id: string;
    password: string;
  }): Promise<MfaChallenge> {
    const payload: MfaChallengePayload = {
      sub: user.id,
      typ: 'mfa',
      pwf: passwordFingerprint(user.password),
    };
    const mfaToken = await this.jwt.signAsync(payload, {
      expiresIn: CHALLENGE_TTL_SECONDS,
    });
    return { mfaRequired: true, mfaToken, expiresIn: CHALLENGE_TTL_SECONDS };
  }

  /** Second sign-in step: challenge token + authenticator or recovery code -> tokens. */
  async completeLogin(mfaToken: string, code: string): Promise<AuthResult> {
    let payload: MfaChallengePayload;
    try {
      payload = await this.jwt.verifyAsync<MfaChallengePayload>(mfaToken);
    } catch {
      throw invalidChallenge();
    }
    if (payload.typ !== 'mfa' || !payload.sub) throw invalidChallenge();

    const outcome = await this.prisma.$transaction(
      async (tx): Promise<Outcome<AuthResult>> => {
        await lockUserRow(tx, payload.sub);
        const user = await tx.user.findUnique({
          where: { id: payload.sub },
          select: {
            ...mfaStateSelect,
            email: true,
            name: true,
            role: true,
            password: true,
            company: { select: { deletedAt: true } },
          },
        });
        if (
          !user ||
          !user.mfaEnabledAt ||
          passwordFingerprint(user.password) !== payload.pwf
        ) {
          return { error: invalidChallenge() };
        }
        if (user.company.deletedAt) {
          return {
            error: new ForbiddenException({
              code: 'ACCOUNT_DEACTIVATED',
              message: 'This company account has been deactivated',
            }),
          };
        }
        const attempt = await this.attempt(tx, user, code, {
          allowRecovery: true,
          failureStatus: HttpStatus.UNAUTHORIZED,
        });
        if ('error' in attempt) return attempt;
        if (attempt.value.kind === 'recovery') {
          await this.audit.record(
            {
              companyId: user.companyId,
              actorUserId: user.id,
              actorType: AuditActorType.USER,
              action: 'auth.mfa_recovery_code_used',
              entityType: 'User',
              entityId: user.id,
              metadata: { remaining: attempt.value.remaining.length },
            },
            tx,
          );
        }
        const tokens = await this.sessions.issue(user, tx);
        return { value: { ...tokens, user: toAuthUserView(user) } };
      },
    );
    if ('error' in outcome) throw outcome.error;
    return outcome.value;
  }

  // ------------------------------------------------------------------ helpers

  /**
   * The one place a second factor is checked. Call with the user row locked. Enforces
   * the lockout, records success (consumes the step or recovery code, clears the
   * counter) and failure (counts it, locks after MAX_FAILED_MFA_ATTEMPTS).
   */
  private async attempt(
    tx: PrismaTx,
    user: MfaState,
    rawCode: string,
    options: {
      allowRecovery: boolean;
      failureStatus: HttpStatus.BAD_REQUEST | HttpStatus.UNAUTHORIZED;
    },
  ): Promise<Outcome<FactorCheck>> {
    const now = new Date();
    if (user.mfaLockedUntil && user.mfaLockedUntil > now) {
      return { error: lockedError(user.mfaLockedUntil) };
    }

    const check = this.checkFactor(user, rawCode, options.allowRecovery);
    if (check) {
      await tx.user.update({
        where: { id: user.id },
        data: {
          mfaFailedAttempts: 0,
          mfaLockedUntil: null,
          ...(check.kind === 'totp'
            ? { mfaLastUsedStep: check.step }
            : { mfaRecoveryCodes: check.remaining }),
        },
      });
      return { value: check };
    }

    const attempts = user.mfaFailedAttempts + 1;
    const lockUntil =
      attempts >= MAX_FAILED_MFA_ATTEMPTS
        ? new Date(now.getTime() + MFA_LOCK_MINUTES * 60_000)
        : null;
    await tx.user.update({
      where: { id: user.id },
      data: {
        mfaFailedAttempts: lockUntil ? 0 : attempts,
        mfaLockedUntil: lockUntil,
      },
    });
    if (!lockUntil) return { error: invalidCode(options.failureStatus) };
    await this.audit.record(
      {
        companyId: user.companyId,
        actorType: AuditActorType.SYSTEM,
        action: 'auth.mfa_locked',
        entityType: 'User',
        entityId: user.id,
        metadata: { lockedUntil: lockUntil.toISOString() },
      },
      tx,
    );
    return { error: lockedError(lockUntil) };
  }

  private checkFactor(
    user: MfaState,
    rawCode: string,
    allowRecovery: boolean,
  ): FactorCheck | null {
    const code = rawCode.trim().replace(/\s/g, '');
    if (!user.mfaSecret) return null;
    if (/^\d{6}$/.test(code)) {
      const step = verifyTotp(this.secretOf(user.mfaSecret), code, {
        afterStep: user.mfaLastUsedStep,
      });
      return step === null ? null : { kind: 'totp', step };
    }
    if (allowRecovery && looksLikeRecoveryCode(code)) {
      const hash = this.hashRecoveryCode(code);
      if (!user.mfaRecoveryCodes.includes(hash)) return null;
      return {
        kind: 'recovery',
        remaining: user.mfaRecoveryCodes.filter((h) => h !== hash),
      };
    }
    return null;
  }

  private hashRecoveryCode(code: string): string {
    return this.recoveryHasher.hash(normalizeRecoveryCode(code));
  }

  private async assertPassword(password: string, hash: string): Promise<void> {
    if (!(await this.passwords.verify(password, hash))) {
      // 400, not 401: the session is fine, only the confirmation was wrong.
      throw new BadRequestException({
        code: 'INVALID_CREDENTIALS',
        message: 'Password is incorrect',
      });
    }
  }

  private secretOf(sealed: string): Buffer {
    return base32Decode(this.box.open(sealed));
  }

  private recordAudit(tx: PrismaTx, actor: AuthUser, action: string) {
    return this.audit.record(
      {
        companyId: actor.companyId,
        actorUserId: actor.id,
        actorType: AuditActorType.USER,
        action,
        entityType: 'User',
        entityId: actor.id,
      },
      tx,
    );
  }
}

function newRecoveryCodes(): string[] {
  const codes = new Set<string>();
  while (codes.size < RECOVERY_CODE_COUNT) codes.add(generateRecoveryCode());
  return [...codes];
}

function clearedMfa() {
  return {
    mfaSecret: null,
    mfaEnabledAt: null,
    mfaLastUsedStep: null,
    mfaRecoveryCodes: [],
    mfaFailedAttempts: 0,
    mfaLockedUntil: null,
  };
}

function mfaAlreadyEnabled() {
  return new ConflictException({
    code: 'MFA_ALREADY_ENABLED',
    message: 'Two-factor authentication is already on',
  });
}

export function mfaNotEnabled() {
  return new ConflictException({
    code: 'MFA_NOT_ENABLED',
    message: 'Two-factor authentication is not on for this account',
  });
}

function invalidCode(status: HttpStatus.BAD_REQUEST | HttpStatus.UNAUTHORIZED) {
  const body = {
    code: 'INVALID_MFA_CODE',
    message: 'The code is invalid or was already used',
  };
  return status === HttpStatus.UNAUTHORIZED
    ? new UnauthorizedException(body)
    : new BadRequestException(body);
}

function invalidChallenge() {
  return new UnauthorizedException({
    code: 'INVALID_MFA_TOKEN',
    message: 'The sign-in attempt expired; please sign in again',
  });
}

function lockedError(until: Date) {
  return new HttpException(
    {
      code: 'MFA_TEMPORARILY_LOCKED',
      message: 'Too many wrong codes; try again later',
      details: { retryAt: until.toISOString() },
    },
    HttpStatus.TOO_MANY_REQUESTS,
  );
}

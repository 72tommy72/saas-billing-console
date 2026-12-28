import { JwtService } from '@nestjs/jwt';
import { Role } from '@prisma/client';
import { base32Decode, totp } from '../src/modules/auth/mfa/totp';
import { TEST_MFA_SECRET, TEST_PASSWORD } from './utils/constants';
import {
  API,
  addUser,
  createPlan,
  createSuperAdmin,
  login,
  loginWithMfa,
  nextMfaCode,
  registerCompany,
  Session,
} from './utils/factories';
import { createTestApp, resetDatabase, TestContext } from './utils/test-app';

const NEW_PASSWORD = 'Fresh-passw0rd';

describe('Account security (e2e)', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestApp();
  });
  beforeEach(() => resetDatabase(ctx));
  afterAll(() => ctx.app.close());

  const forgot = async (email: string) => {
    const res = await ctx
      .http()
      .post(`${API}/auth/forgot-password`)
      .send({ email })
      .expect(202);
    await ctx.drain();
    return res;
  };

  /** Enrols `session`'s user through the API; returns the secret and new session. */
  async function enrol(session: Session) {
    const setup = await ctx
      .http()
      .post(`${API}/auth/mfa/setup`)
      .set(session.auth)
      .expect(200);
    const secret: string = setup.body.secret;
    const enabled = await ctx
      .http()
      .post(`${API}/auth/mfa/enable`)
      .set(session.auth)
      .send({ password: TEST_PASSWORD, code: totp(base32Decode(secret)) })
      .expect(200);
    return {
      secret,
      recoveryCodes: enabled.body.recoveryCodes as string[],
      session: {
        ...session,
        accessToken: enabled.body.accessToken,
        refreshToken: enabled.body.refreshToken,
        auth: { Authorization: `Bearer ${enabled.body.accessToken}` },
      } as Session,
    };
  }

  describe('password reset', () => {
    it('answers the same for unknown and known emails, and only emails real accounts', async () => {
      await registerCompany(ctx, { email: 'known@example.test' });
      await ctx.drain();
      ctx.mail.reset();

      const unknown = await forgot('nobody@example.test');
      const known = await forgot('known@example.test');
      expect(unknown.body).toEqual(known.body);
      expect(ctx.mail.to('nobody@example.test')).toHaveLength(0);
      expect(ctx.mail.to('known@example.test')).toHaveLength(1);
      expect(ctx.mail.sent[0].subject).toMatch(/Reset your .* password/);
    });

    it('resets the password once, signs out every session, and verifies the email', async () => {
      const admin = await registerCompany(ctx, { email: 'reset@example.test' });
      await forgot('reset@example.test');
      const token = ctx.mail.tokenFrom('reset@example.test', '/reset-password');

      await ctx
        .http()
        .post(`${API}/auth/reset-password`)
        .send({ token, newPassword: NEW_PASSWORD })
        .expect(204);

      await ctx
        .http()
        .post(`${API}/auth/login`)
        .send({ email: 'reset@example.test', password: TEST_PASSWORD })
        .expect(401);
      await login(ctx, 'reset@example.test', NEW_PASSWORD);
      const stale = await ctx
        .http()
        .post(`${API}/auth/refresh`)
        .send({ refreshToken: admin.refreshToken })
        .expect(401);
      expect(stale.body.code).toBe('INVALID_REFRESH_TOKEN');

      const again = await ctx
        .http()
        .post(`${API}/auth/reset-password`)
        .send({ token, newPassword: 'Another-passw0rd' })
        .expect(400);
      expect(again.body.code).toBe('INVALID_OR_EXPIRED_TOKEN');

      const user = await ctx.prisma.user.findUniqueOrThrow({
        where: { email: 'reset@example.test' },
      });
      expect(user.emailVerifiedAt).not.toBeNull();
      expect(
        await ctx.prisma.auditLog.count({
          where: { action: 'auth.password_reset', entityId: user.id },
        }),
      ).toBe(1);
    });

    it('stores only a hash of the token and rejects expired or unknown tokens', async () => {
      await registerCompany(ctx, { email: 'expiry@example.test' });
      await forgot('expiry@example.test');
      const token = ctx.mail.tokenFrom(
        'expiry@example.test',
        '/reset-password',
      );
      const row = await ctx.prisma.userToken.findFirstOrThrow({
        where: { purpose: 'PASSWORD_RESET' },
      });
      expect(row.tokenHash).not.toContain(token);

      await ctx.prisma.userToken.update({
        where: { id: row.id },
        data: { expiresAt: new Date(Date.now() - 1000) },
      });
      for (const candidate of [token, 'x'.repeat(43)]) {
        const res = await ctx
          .http()
          .post(`${API}/auth/reset-password`)
          .send({ token: candidate, newPassword: NEW_PASSWORD })
          .expect(400);
        expect(res.body.code).toBe('INVALID_OR_EXPIRED_TOKEN');
      }
    });

    it('sends at most one email a minute, and only the newest link works', async () => {
      await registerCompany(ctx, { email: 'twice@example.test' });
      await ctx.drain();
      ctx.mail.reset();
      await forgot('twice@example.test');
      await forgot('twice@example.test'); // within the cool-down: no second email
      expect(ctx.mail.to('twice@example.test')).toHaveLength(1);
      const first = ctx.mail.tokenFrom('twice@example.test', '/reset-password');

      await ctx.prisma.userToken.updateMany({
        data: { createdAt: new Date(Date.now() - 120_000) },
      });
      await forgot('twice@example.test');
      const second = ctx.mail.tokenFrom(
        'twice@example.test',
        '/reset-password',
      );
      expect(second).not.toBe(first);

      await ctx
        .http()
        .post(`${API}/auth/reset-password`)
        .send({ token: first, newPassword: NEW_PASSWORD })
        .expect(400);
      await ctx
        .http()
        .post(`${API}/auth/reset-password`)
        .send({ token: second, newPassword: NEW_PASSWORD })
        .expect(204);
    });

    it('a link sent to a previous address cannot reset the account', async () => {
      const admin = await registerCompany(ctx);
      const member = await addUser(ctx, admin);
      await forgot(member.user.email);
      const token = ctx.mail.tokenFrom(member.user.email, '/reset-password');
      await ctx
        .http()
        .patch(`${API}/users/${member.user.id}`)
        .set(admin.auth)
        .send({ email: 'moved@example.test' })
        .expect(200);
      await ctx
        .http()
        .post(`${API}/auth/reset-password`)
        .send({ token, newPassword: NEW_PASSWORD })
        .expect(400);
    });

    it('lets a legacy account with an invalidated plaintext password recover', async () => {
      const admin = await registerCompany(ctx);
      await ctx.prisma.user.create({
        data: {
          email: 'legacy@example.test',
          password: 'legacy-plaintext', // what the old API stored
          companyId: admin.user.companyId,
        },
      });
      await ctx
        .http()
        .post(`${API}/auth/login`)
        .send({ email: 'legacy@example.test', password: 'legacy-plaintext' })
        .expect(401);

      await forgot('legacy@example.test');
      await ctx
        .http()
        .post(`${API}/auth/reset-password`)
        .send({
          token: ctx.mail.tokenFrom('legacy@example.test', '/reset-password'),
          newPassword: NEW_PASSWORD,
        })
        .expect(204);
      await login(ctx, 'legacy@example.test', NEW_PASSWORD);
    });

    it('sends nothing for a deactivated company', async () => {
      const admin = await registerCompany(ctx, { email: 'gone@example.test' });
      await ctx.prisma.company.update({
        where: { id: admin.user.companyId },
        data: { deletedAt: new Date() },
      });
      await ctx.drain();
      ctx.mail.reset();
      await forgot('gone@example.test');
      expect(ctx.mail.sent).toHaveLength(0);
    });

    it('a normal password change voids an outstanding reset link', async () => {
      const admin = await registerCompany(ctx, {
        email: 'change@example.test',
      });
      await forgot('change@example.test');
      const token = ctx.mail.tokenFrom(
        'change@example.test',
        '/reset-password',
      );
      await ctx
        .http()
        .post(`${API}/auth/change-password`)
        .set(admin.auth)
        .send({ currentPassword: TEST_PASSWORD, newPassword: NEW_PASSWORD })
        .expect(204);
      await ctx
        .http()
        .post(`${API}/auth/reset-password`)
        .send({ token, newPassword: 'Another-passw0rd' })
        .expect(400);
    });
  });

  describe('email verification', () => {
    it('emails new companies a link that verifies the address once', async () => {
      const admin = await registerCompany(ctx, { email: 'owner@example.test' });
      await ctx.drain();
      const me = await ctx
        .http()
        .get(`${API}/auth/me`)
        .set(admin.auth)
        .expect(200);
      expect(me.body).toMatchObject({
        emailVerified: false,
        mfaEnabled: false,
      });

      const token = ctx.mail.tokenFrom('owner@example.test', '/verify-email');
      const verified = await ctx
        .http()
        .post(`${API}/auth/verify-email`)
        .send({ token })
        .expect(200);
      expect(verified.body).toEqual({ emailVerified: true });
      await ctx
        .http()
        .post(`${API}/auth/verify-email`)
        .send({ token })
        .expect(400);

      const after = await ctx
        .http()
        .get(`${API}/auth/me`)
        .set(admin.auth)
        .expect(200);
      expect(after.body.emailVerified).toBe(true);
      expect(after.body.emailVerifiedAt).toEqual(expect.any(String));
    });

    it('resends while unverified, and refuses once verified', async () => {
      const admin = await registerCompany(ctx, { email: 'again@example.test' });
      await ctx.drain();
      const first = ctx.mail.tokenFrom('again@example.test', '/verify-email');
      await ctx
        .http()
        .post(`${API}/auth/resend-verification`)
        .set(admin.auth)
        .expect(202);
      await ctx.drain();
      const second = ctx.mail.tokenFrom('again@example.test', '/verify-email');
      expect(second).not.toBe(first);
      // Only the newest link works.
      await ctx
        .http()
        .post(`${API}/auth/verify-email`)
        .send({ token: first })
        .expect(400);
      await ctx
        .http()
        .post(`${API}/auth/verify-email`)
        .send({ token: second })
        .expect(200);
      const res = await ctx
        .http()
        .post(`${API}/auth/resend-verification`)
        .set(admin.auth)
        .expect(409);
      expect(res.body.code).toBe('EMAIL_ALREADY_VERIFIED');
    });

    it('invited members get a link, and an email change requires verifying again', async () => {
      const admin = await registerCompany(ctx);
      const member = await addUser(ctx, admin);
      await ctx.drain();
      const invite = ctx.mail.to(member.user.email);
      expect(invite).toHaveLength(1);
      expect(invite[0].text).toContain('You have been added to');
      const oldToken = ctx.mail.tokenFrom(member.user.email, '/verify-email');
      await ctx
        .http()
        .post(`${API}/auth/verify-email`)
        .send({ token: oldToken })
        .expect(200);

      const changed = await ctx
        .http()
        .patch(`${API}/users/${member.user.id}`)
        .set(admin.auth)
        .send({ email: 'renamed@example.test' })
        .expect(200);
      expect(changed.body.emailVerifiedAt).toBeNull();
      await ctx.drain();
      const mail = ctx.mail.to('renamed@example.test');
      expect(mail).toHaveLength(1);
      expect(mail[0].text).toContain('was changed to this one');
      await ctx
        .http()
        .post(`${API}/auth/verify-email`)
        .send({
          token: ctx.mail.tokenFrom('renamed@example.test', '/verify-email'),
        })
        .expect(200);

      // Re-saving the same address changes nothing and sends nothing.
      ctx.mail.reset();
      const same = await ctx
        .http()
        .patch(`${API}/users/${member.user.id}`)
        .set(admin.auth)
        .send({ email: 'renamed@example.test' })
        .expect(200);
      expect(same.body.emailVerifiedAt).not.toBeNull();
      await ctx.drain();
      expect(ctx.mail.sent).toHaveLength(0);
    });
  });

  describe('two-factor authentication', () => {
    it('enrols with a code, returns recovery codes once, and signs out other sessions', async () => {
      const admin = await registerCompany(ctx, { email: 'mfa@example.test' });
      const otherDevice = await login(ctx, 'mfa@example.test');

      const setup = await ctx
        .http()
        .post(`${API}/auth/mfa/setup`)
        .set(admin.auth)
        .expect(200);
      expect(setup.body.otpauthUrl).toMatch(
        /^otpauth:\/\/totp\/.+:mfa%40example\.test\?secret=[A-Z2-7]{32}&issuer=/,
      );

      const wrong = await ctx
        .http()
        .post(`${API}/auth/mfa/enable`)
        .set(admin.auth)
        .send({ password: TEST_PASSWORD, code: '000000' })
        .expect(400);
      expect(wrong.body.code).toBe('INVALID_MFA_CODE');
      // A stolen access token alone cannot enrol the thief's authenticator.
      const noPassword = await ctx
        .http()
        .post(`${API}/auth/mfa/enable`)
        .set(admin.auth)
        .send({
          password: 'Not-the-passw0rd',
          code: totp(base32Decode(setup.body.secret)),
        })
        .expect(400);
      expect(noPassword.body.code).toBe('INVALID_CREDENTIALS');

      const { recoveryCodes, session } = await enrol(admin);
      expect(recoveryCodes).toHaveLength(10);
      expect(new Set(recoveryCodes).size).toBe(10);

      await ctx
        .http()
        .post(`${API}/auth/refresh`)
        .send({ refreshToken: otherDevice.refreshToken })
        .expect(401);
      const me = await ctx
        .http()
        .get(`${API}/auth/me`)
        .set(session.auth)
        .expect(200);
      expect(me.body.mfaEnabled).toBe(true);

      const twice = await ctx
        .http()
        .post(`${API}/auth/mfa/setup`)
        .set(session.auth)
        .expect(409);
      expect(twice.body.code).toBe('MFA_ALREADY_ENABLED');

      // The owner is told, so an unexpected enrolment does not go unnoticed.
      await ctx.drain();
      expect(
        ctx.mail.to('mfa@example.test').map((m) => m.subject),
      ).toContainEqual(
        expect.stringContaining('Two-factor authentication is on'),
      );
    });

    it('signing out everywhere also ends access tokens, not only refresh tokens', async () => {
      const admin = await registerCompany(ctx);
      const jwt = ctx.app.get(JwtService);
      const earlier = await jwt.signAsync({
        sub: admin.user.id,
        companyId: admin.user.companyId,
        role: admin.user.role,
        typ: 'access',
        iat: Math.floor(Date.now() / 1000) - 60,
      });
      const bearer = { Authorization: `Bearer ${earlier}` };
      await ctx.http().get(`${API}/auth/me`).set(bearer).expect(200);

      await ctx
        .http()
        .post(`${API}/auth/change-password`)
        .set(admin.auth)
        .send({ currentPassword: TEST_PASSWORD, newPassword: NEW_PASSWORD })
        .expect(204);
      const res = await ctx
        .http()
        .get(`${API}/auth/me`)
        .set(bearer)
        .expect(401);
      expect(res.body.code).toBe('INVALID_TOKEN');
      const fresh = await login(ctx, admin.user.email, NEW_PASSWORD);
      await ctx.http().get(`${API}/auth/me`).set(fresh.auth).expect(200);
    });

    it('access tokens issued before two-factor was turned on stop working', async () => {
      const admin = await registerCompany(ctx);
      const { session } = await enrol(admin);
      const jwt = ctx.app.get(JwtService);
      const before = await jwt.signAsync({
        sub: admin.user.id,
        companyId: admin.user.companyId,
        role: admin.user.role,
        typ: 'access',
        iat: Math.floor(Date.now() / 1000) - 60,
      });
      const res = await ctx
        .http()
        .get(`${API}/auth/me`)
        .set({ Authorization: `Bearer ${before}` })
        .expect(401);
      expect(res.body.code).toBe('INVALID_TOKEN');
      await ctx.http().get(`${API}/auth/me`).set(session.auth).expect(200);
    });

    it('the lockout also covers disabling and regenerating recovery codes', async () => {
      const admin = await registerCompany(ctx, { email: 'guess@example.test' });
      const { secret, session, recoveryCodes } = await enrol(admin);
      const statuses: number[] = [];
      for (let i = 0; i < 3; i++) {
        const res = await ctx
          .http()
          .post(`${API}/auth/mfa/recovery-codes`)
          .set(session.auth)
          .send({ code: '000000' });
        statuses.push(res.status);
      }
      for (let i = 0; i < 2; i++) {
        const res = await ctx
          .http()
          .post(`${API}/auth/mfa/disable`)
          .set(session.auth)
          .send({ password: TEST_PASSWORD, code: '000000' });
        statuses.push(res.status);
      }
      expect(statuses).toEqual([400, 400, 400, 400, 429]);

      // Locked everywhere now, even with the right code.
      const code = await nextMfaCode(ctx, 'guess@example.test', secret);
      await ctx
        .http()
        .post(`${API}/auth/mfa/recovery-codes`)
        .set(session.auth)
        .send({ code })
        .expect(429);
      const { body } = await ctx
        .http()
        .post(`${API}/auth/login`)
        .send({ email: 'guess@example.test', password: TEST_PASSWORD })
        .expect(200);
      await ctx
        .http()
        .post(`${API}/auth/login/mfa`)
        .send({ mfaToken: body.mfaToken, code })
        .expect(429);
      // Recovery codes are never accepted where an authenticator code is required.
      await ctx.prisma.user.update({
        where: { email: 'guess@example.test' },
        data: { mfaLockedUntil: null },
      });
      const recovery = await ctx
        .http()
        .post(`${API}/auth/mfa/recovery-codes`)
        .set(session.auth)
        .send({ code: recoveryCodes[0] })
        .expect(400);
      expect(recovery.body.code).toBe('INVALID_MFA_CODE');
    });

    it('encrypts the secret at rest and never returns MFA internals', async () => {
      const admin = await registerCompany(ctx);
      const { secret, recoveryCodes, session } = await enrol(admin);
      const stored = await ctx.prisma.user.findUniqueOrThrow({
        where: { id: admin.user.id },
        select: { mfaSecret: true, mfaRecoveryCodes: true },
      });
      expect(stored.mfaSecret).toMatch(/^v1\./);
      expect(stored.mfaSecret).not.toContain(secret);
      expect(stored.mfaRecoveryCodes).toHaveLength(10);
      for (const code of recoveryCodes) {
        expect(stored.mfaRecoveryCodes.join()).not.toContain(
          code.replace('-', ''),
        );
      }

      const list = await ctx
        .http()
        .get(`${API}/users`)
        .set(session.auth)
        .expect(200);
      const body = JSON.stringify(list.body);
      expect(list.body.data[0].mfaEnabledAt).toEqual(expect.any(String));
      expect(body).not.toContain('mfaSecret');
      expect(body).not.toContain('mfaRecoveryCodes');
      const me = await ctx
        .http()
        .get(`${API}/auth/me`)
        .set(session.auth)
        .expect(200);
      expect(JSON.stringify(me.body)).not.toContain('mfaSecret');
    });

    it('requires the second step at sign-in and never accepts a code twice', async () => {
      const admin = await registerCompany(ctx, {
        email: 'twostep@example.test',
      });
      const { secret } = await enrol(admin);

      const first = await ctx
        .http()
        .post(`${API}/auth/login`)
        .send({ email: 'twostep@example.test', password: TEST_PASSWORD })
        .expect(200);
      expect(first.body).toEqual({
        mfaRequired: true,
        mfaToken: expect.any(String),
        expiresIn: 300,
      });
      expect(first.body.accessToken).toBeUndefined();
      // The challenge token is not an access token.
      await ctx
        .http()
        .get(`${API}/auth/me`)
        .set({ Authorization: `Bearer ${first.body.mfaToken}` })
        .expect(401);

      const code = await nextMfaCode(ctx, 'twostep@example.test', secret);
      const second = await ctx
        .http()
        .post(`${API}/auth/login/mfa`)
        .send({ mfaToken: first.body.mfaToken, code })
        .expect(200);
      expect(second.body.user.email).toBe('twostep@example.test');
      await ctx
        .http()
        .get(`${API}/auth/me`)
        .set({ Authorization: `Bearer ${second.body.accessToken}` })
        .expect(200);

      const replay = await ctx
        .http()
        .post(`${API}/auth/login/mfa`)
        .send({ mfaToken: first.body.mfaToken, code })
        .expect(401);
      expect(replay.body.code).toBe('INVALID_MFA_CODE');
    });

    it('rejects forged, expired and access tokens as the challenge', async () => {
      const admin = await registerCompany(ctx);
      await enrol(admin);
      const jwt = ctx.app.get(JwtService);
      const expired = await jwt.signAsync(
        { sub: admin.user.id, typ: 'mfa', pwf: 'x' },
        { expiresIn: -10 },
      );
      for (const mfaToken of [admin.accessToken, expired, 'a'.repeat(40)]) {
        const res = await ctx
          .http()
          .post(`${API}/auth/login/mfa`)
          .send({ mfaToken, code: '123456' })
          .expect(401);
        expect(res.body.code).toBe('INVALID_MFA_TOKEN');
      }
    });

    it('accepts each recovery code once', async () => {
      const admin = await registerCompany(ctx, {
        email: 'recover@example.test',
      });
      const { recoveryCodes } = await enrol(admin);
      const challenge = async () =>
        (
          await ctx
            .http()
            .post(`${API}/auth/login`)
            .send({ email: 'recover@example.test', password: TEST_PASSWORD })
            .expect(200)
        ).body.mfaToken as string;

      await ctx
        .http()
        .post(`${API}/auth/login/mfa`)
        .send({
          mfaToken: await challenge(),
          code: recoveryCodes[0].toUpperCase(),
        })
        .expect(200);
      await ctx
        .http()
        .post(`${API}/auth/login/mfa`)
        .send({ mfaToken: await challenge(), code: recoveryCodes[0] })
        .expect(401);

      const user = await ctx.prisma.user.findUniqueOrThrow({
        where: { email: 'recover@example.test' },
        select: { mfaRecoveryCodes: true },
      });
      expect(user.mfaRecoveryCodes).toHaveLength(9);
      expect(
        await ctx.prisma.auditLog.count({
          where: { action: 'auth.mfa_recovery_code_used' },
        }),
      ).toBe(1);
    });

    it('locks the second step after five wrong codes', async () => {
      const admin = await registerCompany(ctx, { email: 'lock@example.test' });
      const { secret } = await enrol(admin);
      const { body } = await ctx
        .http()
        .post(`${API}/auth/login`)
        .send({ email: 'lock@example.test', password: TEST_PASSWORD })
        .expect(200);

      const statuses: number[] = [];
      for (let i = 0; i < 5; i++) {
        const res = await ctx
          .http()
          .post(`${API}/auth/login/mfa`)
          .send({ mfaToken: body.mfaToken, code: '000000' });
        statuses.push(res.status);
      }
      expect(statuses).toEqual([401, 401, 401, 401, 429]);

      const locked = await ctx
        .http()
        .post(`${API}/auth/login/mfa`)
        .send({
          mfaToken: body.mfaToken,
          code: await nextMfaCode(ctx, 'lock@example.test', secret),
        })
        .expect(429);
      expect(locked.body.code).toBe('MFA_TEMPORARILY_LOCKED');
      expect(locked.body.details.retryAt).toEqual(expect.any(String));

      // Once the lock has passed, the right code works again.
      await ctx.prisma.user.update({
        where: { email: 'lock@example.test' },
        data: { mfaLockedUntil: new Date(Date.now() - 1000) },
      });
      await ctx
        .http()
        .post(`${API}/auth/login/mfa`)
        .send({
          mfaToken: body.mfaToken,
          code: await nextMfaCode(ctx, 'lock@example.test', secret),
        })
        .expect(200);
    });

    it('a password reset voids pending challenges but never bypasses the second factor', async () => {
      const admin = await registerCompany(ctx, { email: 'both@example.test' });
      const { secret } = await enrol(admin);
      const pending = await ctx
        .http()
        .post(`${API}/auth/login`)
        .send({ email: 'both@example.test', password: TEST_PASSWORD })
        .expect(200);

      await forgot('both@example.test');
      await ctx
        .http()
        .post(`${API}/auth/reset-password`)
        .send({
          token: ctx.mail.tokenFrom('both@example.test', '/reset-password'),
          newPassword: NEW_PASSWORD,
        })
        .expect(204);

      const stale = await ctx
        .http()
        .post(`${API}/auth/login/mfa`)
        .send({
          mfaToken: pending.body.mfaToken,
          code: await nextMfaCode(ctx, 'both@example.test', secret),
        })
        .expect(401);
      expect(stale.body.code).toBe('INVALID_MFA_TOKEN');

      const again = await ctx
        .http()
        .post(`${API}/auth/login`)
        .send({ email: 'both@example.test', password: NEW_PASSWORD })
        .expect(200);
      expect(again.body.mfaRequired).toBe(true);
    });

    it('turns off only with the password and a code; regenerating replaces recovery codes', async () => {
      const admin = await registerCompany(ctx, { email: 'off@example.test' });
      const { secret, recoveryCodes, session } = await enrol(admin);

      const regenerated = await ctx
        .http()
        .post(`${API}/auth/mfa/recovery-codes`)
        .set(session.auth)
        .send({ code: await nextMfaCode(ctx, 'off@example.test', secret) })
        .expect(200);
      expect(regenerated.body.recoveryCodes).toHaveLength(10);

      const badPassword = await ctx
        .http()
        .post(`${API}/auth/mfa/disable`)
        .set(session.auth)
        .send({
          password: 'Wrong-passw0rd',
          code: regenerated.body.recoveryCodes[0],
        })
        .expect(400);
      expect(badPassword.body.code).toBe('INVALID_CREDENTIALS');
      // Old recovery codes died with the regeneration.
      const oldCode = await ctx
        .http()
        .post(`${API}/auth/mfa/disable`)
        .set(session.auth)
        .send({ password: TEST_PASSWORD, code: recoveryCodes[0] })
        .expect(400);
      expect(oldCode.body.code).toBe('INVALID_MFA_CODE');

      await ctx
        .http()
        .post(`${API}/auth/mfa/disable`)
        .set(session.auth)
        .send({
          password: TEST_PASSWORD,
          code: regenerated.body.recoveryCodes[0],
        })
        .expect(204);
      const plain = await login(ctx, 'off@example.test');
      expect(plain.accessToken).toEqual(expect.any(String));
      expect(
        await ctx.prisma.auditLog.count({
          where: {
            action: { in: ['auth.mfa_enabled', 'auth.mfa_disabled'] },
            entityId: admin.user.id,
          },
        }),
      ).toBe(2);
    });

    it('an ADMIN with two-factor can reset a member’s, but not their own or another company’s', async () => {
      const owner = await registerCompany(ctx);
      const member = await addUser(ctx, owner);
      const enrolled = await enrol(member);

      // An admin who doesn't use two-factor can't strip it from someone else.
      const unprotected = await ctx
        .http()
        .delete(`${API}/users/${member.user.id}/mfa`)
        .set(owner.auth)
        .expect(403);
      expect(unprotected.body.code).toBe('MFA_REQUIRED_FOR_ACTION');
      const admin = (await enrol(owner)).session;

      const own = await ctx
        .http()
        .delete(`${API}/users/${admin.user.id}/mfa`)
        .set(admin.auth)
        .expect(400);
      expect(own.body.code).toBe('CANNOT_RESET_OWN_MFA');

      const outsider = await registerCompany(ctx);
      await ctx
        .http()
        .delete(`${API}/users/${member.user.id}/mfa`)
        .set(outsider.auth)
        .expect(404);
      await ctx
        .http()
        .delete(`${API}/users/${member.user.id}/mfa`)
        .set(enrolled.session.auth) // a USER is not an ADMIN
        .expect(403);

      await ctx
        .http()
        .delete(`${API}/users/${member.user.id}/mfa`)
        .set(admin.auth)
        .expect(204);
      await ctx
        .http()
        .post(`${API}/auth/refresh`)
        .send({ refreshToken: enrolled.session.refreshToken })
        .expect(401);
      const plain = await login(ctx, member.user.email);
      expect(plain.accessToken).toEqual(expect.any(String));

      const notOn = await ctx
        .http()
        .delete(`${API}/users/${member.user.id}/mfa`)
        .set(admin.auth)
        .expect(409);
      expect(notOn.body.code).toBe('MFA_NOT_ENABLED');
      expect(
        await ctx.prisma.auditLog.count({
          where: { action: 'user.mfa_reset' },
        }),
      ).toBe(1);
      await ctx.drain();
      expect(
        ctx.mail.to(member.user.email).map((m) => m.subject),
      ).toContainEqual(
        expect.stringContaining('Two-factor authentication was removed'),
      );
    });
  });

  describe('security notices and emailed-link hygiene', () => {
    const subjects = (address: string) =>
      ctx.mail.to(address).map((m) => m.subject);

    it('tells users about password and email changes; the old address hears about a new one', async () => {
      const admin = await registerCompany(ctx, { email: 'boss@example.test' });
      const member = await addUser(ctx, admin);
      await ctx.drain();
      ctx.mail.reset();

      await ctx
        .http()
        .post(`${API}/auth/change-password`)
        .set(admin.auth)
        .send({ currentPassword: TEST_PASSWORD, newPassword: NEW_PASSWORD })
        .expect(204);
      const boss = await login(ctx, 'boss@example.test', NEW_PASSWORD);

      await ctx
        .http()
        .patch(`${API}/users/${member.user.id}`)
        .set(boss.auth)
        .send({ email: 'newaddress@example.test' })
        .expect(200);
      await ctx
        .http()
        .patch(`${API}/users/${member.user.id}`)
        .set(boss.auth)
        .send({ password: 'Set-by-admin1' })
        .expect(200);
      await forgot('newaddress@example.test');
      await ctx
        .http()
        .post(`${API}/auth/reset-password`)
        .send({
          token: ctx.mail.tokenFrom(
            'newaddress@example.test',
            '/reset-password',
          ),
          newPassword: NEW_PASSWORD,
        })
        .expect(204);
      await ctx.drain();

      expect(subjects('boss@example.test')).toEqual([
        expect.stringContaining('Your password was changed'),
      ]);
      const oldAddress = ctx.mail.to(member.user.email);
      expect(oldAddress).toHaveLength(1);
      expect(oldAddress[0].subject).toContain('Your sign-in email was changed');
      expect(oldAddress[0].text).toContain('n***@example.test');
      expect(oldAddress[0].text).not.toContain('newaddress@example.test');
      expect(subjects('newaddress@example.test')).toEqual(
        expect.arrayContaining([
          expect.stringContaining('Confirm your email'),
          expect.stringContaining('An administrator set a new password'),
          expect.stringContaining('Reset your'),
          expect.stringContaining('Your password was reset'),
        ]),
      );
    });

    it('an email change voids earlier links, even if the address changes back', async () => {
      const admin = await registerCompany(ctx);
      const member = await addUser(ctx, admin);
      const original = member.user.email;
      await forgot(original);
      const token = ctx.mail.tokenFrom(original, '/reset-password');
      for (const email of ['elsewhere@example.test', original]) {
        await ctx
          .http()
          .patch(`${API}/users/${member.user.id}`)
          .set(admin.auth)
          .send({ email })
          .expect(200);
      }
      await ctx
        .http()
        .post(`${API}/auth/reset-password`)
        .send({ token, newPassword: NEW_PASSWORD })
        .expect(400);
    });

    it('a password set by an admin voids an outstanding reset link', async () => {
      const admin = await registerCompany(ctx);
      const member = await addUser(ctx, admin);
      await forgot(member.user.email);
      const token = ctx.mail.tokenFrom(member.user.email, '/reset-password');
      await ctx
        .http()
        .patch(`${API}/users/${member.user.id}`)
        .set(admin.auth)
        .send({ password: 'Set-by-admin1' })
        .expect(200);
      await ctx
        .http()
        .post(`${API}/auth/reset-password`)
        .send({ token, newPassword: NEW_PASSWORD })
        .expect(400);
      await login(ctx, member.user.email, 'Set-by-admin1');
    });
  });

  describe('SUPER_ADMIN must use two-factor authentication', () => {
    it('can only enrol until two-factor is on, then gets full access', async () => {
      await createPlan(ctx.prisma, { isActive: false });
      const root = await createSuperAdmin(ctx, { withMfa: false });

      const blocked = await ctx
        .http()
        .get(`${API}/admin/metrics`)
        .set(root.auth)
        .expect(403);
      expect(blocked.body.code).toBe('MFA_ENROLLMENT_REQUIRED');
      await ctx
        .http()
        .post(`${API}/plans`)
        .set(root.auth)
        .send({ name: 'Nope', unitAmount: 100, features: {} })
        .expect(403);
      // Public routes treat an un-enrolled operator as anonymous.
      const plans = await ctx
        .http()
        .get(`${API}/plans?includeInactive=true`)
        .set(root.auth)
        .expect(200);
      expect(plans.body).toEqual([]);
      const me = await ctx
        .http()
        .get(`${API}/auth/me`)
        .set(root.auth)
        .expect(200);
      expect(me.body.mfaEnabled).toBe(false);

      const { session } = await enrol(root);
      await ctx
        .http()
        .get(`${API}/admin/metrics`)
        .set(session.auth)
        .expect(200);

      const disable = await ctx
        .http()
        .post(`${API}/auth/mfa/disable`)
        .set(session.auth)
        .send({ password: TEST_PASSWORD, code: '123456' })
        .expect(403);
      expect(disable.body.code).toBe('MFA_REQUIRED_FOR_ROLE');
    });

    it('signs in with the second factor like everyone else', async () => {
      const root = await createSuperAdmin(ctx);
      const again = await loginWithMfa(ctx, root.user.email, TEST_MFA_SECRET);
      await ctx.http().get(`${API}/admin/metrics`).set(again.auth).expect(200);
      const stored = await ctx.prisma.user.findUniqueOrThrow({
        where: { id: root.user.id },
        select: { role: true },
      });
      expect(stored.role).toBe(Role.SUPER_ADMIN);
    });
  });
});

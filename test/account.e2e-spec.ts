import { JwtService } from '@nestjs/jwt';
import { TEST_PASSWORD } from './utils/constants';
import { API, addUser, login, registerCompany } from './utils/factories';
import { createTestApp, resetDatabase, TestContext } from './utils/test-app';

describe('Self-service account (e2e)', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestApp();
  });
  beforeEach(() => resetDatabase(ctx));
  afterAll(() => ctx.app.close());

  describe('profile', () => {
    it('lets any user rename themselves, and nothing else', async () => {
      const admin = await registerCompany(ctx);
      const member = await addUser(ctx, admin);
      const res = await ctx
        .http()
        .patch(`${API}/auth/me`)
        .set(member.auth)
        .send({ name: '  Omar Khaled ' })
        .expect(200);
      expect(res.body).toMatchObject({ name: 'Omar Khaled', role: 'USER' });

      for (const body of [{ role: 'ADMIN' }, { email: 'x@example.test' }]) {
        const rejected = await ctx
          .http()
          .patch(`${API}/auth/me`)
          .set(member.auth)
          .send({ name: 'Omar Khaled', ...body })
          .expect(400);
        expect(rejected.body.code).toBe('VALIDATION_ERROR');
      }
    });
  });

  describe('changing the sign-in email', () => {
    it('changes only after the link sent to the new address is opened', async () => {
      const admin = await registerCompany(ctx, { email: 'old@example.test' });
      await ctx.drain();
      ctx.mail.reset();

      await ctx
        .http()
        .post(`${API}/auth/change-email`)
        .set(admin.auth)
        .send({ newEmail: 'New@Example.test', password: TEST_PASSWORD })
        .expect(202);
      await ctx.drain();

      // Nothing changed yet; the old address was told about the request.
      await login(ctx, 'old@example.test');
      const told = ctx.mail.to('old@example.test');
      expect(told).toHaveLength(1);
      expect(told[0].subject).toContain(
        'Someone asked to change your sign-in email',
      );
      expect(told[0].text).toContain('n***@example.test');

      const token = ctx.mail.tokenFrom(
        'new@example.test',
        '/confirm-email-change',
      );
      const confirmed = await ctx
        .http()
        .post(`${API}/auth/confirm-email-change`)
        .send({ token })
        .expect(200);
      expect(confirmed.body).toEqual({ email: 'new@example.test' });
      await ctx
        .http()
        .post(`${API}/auth/confirm-email-change`)
        .send({ token })
        .expect(400);

      const fresh = await login(ctx, 'new@example.test');
      const me = await ctx
        .http()
        .get(`${API}/auth/me`)
        .set(fresh.auth)
        .expect(200);
      expect(me.body).toMatchObject({
        email: 'new@example.test',
        emailVerified: true,
      });
      await ctx
        .http()
        .post(`${API}/auth/login`)
        .send({ email: 'old@example.test', password: TEST_PASSWORD })
        .expect(401);
      await ctx.drain();
      expect(ctx.mail.to('old@example.test').map((m) => m.subject)).toEqual(
        expect.arrayContaining([
          expect.stringContaining('Your sign-in email was changed'),
        ]),
      );
    });

    it('requires the password and a free, different address', async () => {
      const admin = await registerCompany(ctx, { email: 'me@example.test' });
      const other = await registerCompany(ctx, { email: 'taken@example.test' });
      expect(other.user.email).toBe('taken@example.test');
      const cases: [Record<string, string>, number, string][] = [
        [
          { newEmail: 'n@example.test', password: 'Wrong-passw0rd' },
          400,
          'INVALID_CREDENTIALS',
        ],
        [
          { newEmail: 'me@example.test', password: TEST_PASSWORD },
          400,
          'SAME_EMAIL',
        ],
        [
          { newEmail: 'taken@example.test', password: TEST_PASSWORD },
          409,
          'EMAIL_ALREADY_REGISTERED',
        ],
      ];
      for (const [body, status, code] of cases) {
        const res = await ctx
          .http()
          .post(`${API}/auth/change-email`)
          .set(admin.auth)
          .send(body)
          .expect(status);
        expect(res.body.code).toBe(code);
      }
    });

    it('the link dies if an admin changes the address first, or someone takes it', async () => {
      const admin = await registerCompany(ctx);
      const member = await addUser(ctx, admin);
      await ctx
        .http()
        .post(`${API}/auth/change-email`)
        .set(member.auth)
        .send({ newEmail: 'wanted@example.test', password: TEST_PASSWORD })
        .expect(202);
      await ctx.drain();
      const token = ctx.mail.tokenFrom(
        'wanted@example.test',
        '/confirm-email-change',
      );
      await ctx
        .http()
        .patch(`${API}/users/${member.user.id}`)
        .set(admin.auth)
        .send({ email: 'by-admin@example.test' })
        .expect(200);
      await ctx
        .http()
        .post(`${API}/auth/confirm-email-change`)
        .send({ token })
        .expect(400);

      // A second request, then the address gets registered by someone else.
      const session = await login(ctx, 'by-admin@example.test');
      await ctx
        .http()
        .post(`${API}/auth/change-email`)
        .set(session.auth)
        .send({ newEmail: 'contested@example.test', password: TEST_PASSWORD })
        .expect(202);
      await ctx.drain();
      const second = ctx.mail.tokenFrom(
        'contested@example.test',
        '/confirm-email-change',
      );
      await registerCompany(ctx, { email: 'contested@example.test' });
      const res = await ctx
        .http()
        .post(`${API}/auth/confirm-email-change`)
        .send({ token: second })
        .expect(409);
      expect(res.body.code).toBe('EMAIL_ALREADY_REGISTERED');
    });
  });

  describe('pending email change vs. securing the account', () => {
    it('a password reset cancels a pending email change (takeover attempt)', async () => {
      const victim = await registerCompany(ctx, {
        email: 'victim@example.test',
      });
      // Someone who knows the password asks to move the account to their inbox...
      await ctx
        .http()
        .post(`${API}/auth/change-email`)
        .set(victim.auth)
        .send({ newEmail: 'attacker@example.test', password: TEST_PASSWORD })
        .expect(202);
      await ctx.drain();
      const token = ctx.mail.tokenFrom(
        'attacker@example.test',
        '/confirm-email-change',
      );
      // ...the owner gets the notice and resets the password...
      await ctx
        .http()
        .post(`${API}/auth/forgot-password`)
        .send({ email: 'victim@example.test' })
        .expect(202);
      await ctx.drain();
      await ctx
        .http()
        .post(`${API}/auth/reset-password`)
        .send({
          token: ctx.mail.tokenFrom('victim@example.test', '/reset-password'),
          newPassword: 'Owner-again-1',
        })
        .expect(204);
      // ...and the attacker's link is dead.
      await ctx
        .http()
        .post(`${API}/auth/confirm-email-change`)
        .send({ token })
        .expect(400);
      await login(ctx, 'victim@example.test', 'Owner-again-1');
    });
  });

  describe('signing out other devices', () => {
    it('ends every other session and returns a fresh one for this device', async () => {
      const admin = await registerCompany(ctx, { email: 'multi@example.test' });
      const laptop = await login(ctx, 'multi@example.test');
      const jwt = ctx.app.get(JwtService);
      const oldAccess = await jwt.signAsync({
        sub: admin.user.id,
        companyId: admin.user.companyId,
        role: admin.user.role,
        typ: 'access',
        iat: Math.floor(Date.now() / 1000) - 60,
      });

      // A bare access token is not enough: this device's refresh token is required.
      for (const body of [
        {},
        { refreshToken: laptop.refreshToken.replace(/.$/, 'x') },
      ]) {
        await ctx
          .http()
          .post(`${API}/auth/logout-others`)
          .set(admin.auth)
          .send(body)
          .expect(400);
      }
      const res = await ctx
        .http()
        .post(`${API}/auth/logout-others`)
        .set(admin.auth)
        .send({ refreshToken: admin.refreshToken })
        .expect(200);
      expect(res.body).toMatchObject({
        accessToken: expect.any(String),
        refreshToken: expect.any(String),
      });

      await ctx
        .http()
        .post(`${API}/auth/refresh`)
        .send({ refreshToken: laptop.refreshToken })
        .expect(401);
      await ctx
        .http()
        .get(`${API}/auth/me`)
        .set({ Authorization: `Bearer ${oldAccess}` })
        .expect(401);
      await ctx
        .http()
        .get(`${API}/auth/me`)
        .set({ Authorization: `Bearer ${res.body.accessToken}` })
        .expect(200);
      await ctx
        .http()
        .post(`${API}/auth/refresh`)
        .send({ refreshToken: res.body.refreshToken })
        .expect(200);
      expect(
        await ctx.prisma.auditLog.count({
          where: { action: 'auth.signed_out_other_sessions' },
        }),
      ).toBe(1);
    });
  });
});

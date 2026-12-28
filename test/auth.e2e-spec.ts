import { JwtService } from '@nestjs/jwt';
import { TEST_PASSWORD } from './utils/constants';
import { API, addUser, login, registerCompany } from './utils/factories';
import { createTestApp, resetDatabase, TestContext } from './utils/test-app';

describe('Authentication (e2e)', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestApp();
  });
  beforeEach(() => resetDatabase(ctx));
  afterAll(() => ctx.app.close());

  describe('register', () => {
    it('creates the company and an ADMIN user, and stores only a bcrypt hash', async () => {
      const session = await registerCompany(ctx, {
        email: 'Owner@Acme.TEST',
        companyName: 'Acme',
      });
      expect(session.user.role).toBe('ADMIN');
      expect(session.user.email).toBe('owner@acme.test'); // normalised

      const stored = await ctx.prisma.user.findUniqueOrThrow({
        where: { id: session.user.id },
        omit: { password: false },
      });
      expect(stored.password).toMatch(/^\$2[aby]\$\d{2}\$/);
      expect(stored.password).not.toContain(TEST_PASSWORD);

      const company = await ctx.prisma.company.findUniqueOrThrow({
        where: { id: session.user.companyId },
      });
      expect(company.name).toBe('Acme');
    });

    it('rejects a duplicate email with 409', async () => {
      await registerCompany(ctx, { email: 'dup@example.test' });
      const res = await ctx
        .http()
        .post(`${API}/auth/register`)
        .send({
          companyName: 'Other',
          name: 'X Y',
          email: 'dup@example.test',
          password: TEST_PASSWORD,
        })
        .expect(409);
      expect(res.body.code).toBe('UNIQUE_CONSTRAINT_VIOLATION');
    });

    it('rejects weak passwords without echoing them back', async () => {
      const res = await ctx
        .http()
        .post(`${API}/auth/register`)
        .send({
          companyName: 'Acme',
          name: 'A B',
          email: 'weak@example.test',
          password: 'short',
        })
        .expect(400);
      expect(res.body.code).toBe('VALIDATION_ERROR');
      expect(res.body.details.map((d: any) => d.path)).toContain('password');
      expect(JSON.stringify(res.body)).not.toContain('short"');
    });

    it('rejects unknown fields (no mass assignment of role/companyId)', async () => {
      const res = await ctx
        .http()
        .post(`${API}/auth/register`)
        .send({
          companyName: 'Acme',
          name: 'A B',
          email: 'mass@example.test',
          password: TEST_PASSWORD,
          role: 'SUPER_ADMIN',
        })
        .expect(400);
      expect(res.body.details[0].path).toBe('role');
    });
  });

  describe('login', () => {
    it('returns a token pair for valid credentials', async () => {
      await registerCompany(ctx, { email: 'login@example.test' });
      const session = await login(ctx, 'login@example.test');
      expect(session.accessToken).toBeTruthy();
      expect(session.refreshToken).toHaveLength(64);
    });

    it('uses the same 401 for a wrong password and an unknown email', async () => {
      await registerCompany(ctx, { email: 'known@example.test' });
      const wrong = await ctx
        .http()
        .post(`${API}/auth/login`)
        .send({ email: 'known@example.test', password: 'Wrong1234' })
        .expect(401);
      const unknown = await ctx
        .http()
        .post(`${API}/auth/login`)
        .send({ email: 'nobody@example.test', password: 'Wrong1234' })
        .expect(401);
      expect(wrong.body.code).toBe('INVALID_CREDENTIALS');
      expect(unknown.body.message).toBe(wrong.body.message);
    });

    it('never accepts a legacy plaintext password stored before the migration', async () => {
      const session = await registerCompany(ctx, {
        email: 'legacy@example.test',
      });
      await ctx.prisma.user.update({
        where: { id: session.user.id },
        data: { password: 'plain123' },
      });
      await ctx
        .http()
        .post(`${API}/auth/login`)
        .send({ email: 'legacy@example.test', password: 'plain123' })
        .expect(401);
    });
  });

  describe('access tokens', () => {
    it('protects routes by default', async () => {
      const res = await ctx.http().get(`${API}/auth/me`).expect(401);
      expect(res.body.code).toBe('AUTH_REQUIRED');
    });

    it('rejects malformed tokens and tokens signed with another secret', async () => {
      await ctx
        .http()
        .get(`${API}/auth/me`)
        .set('Authorization', 'Bearer not-a-jwt')
        .expect(401);
      const session = await registerCompany(ctx);
      const forged = new JwtService({
        secret: 'another-secret-another-secret-123456',
      }).sign({
        sub: session.user.id,
        companyId: session.user.companyId,
        role: 'SUPER_ADMIN',
        typ: 'access',
      });
      const res = await ctx
        .http()
        .get(`${API}/auth/me`)
        .set('Authorization', `Bearer ${forged}`)
        .expect(401);
      expect(res.body.code).toBe('INVALID_TOKEN');
    });

    it('ignores the role claimed in the token and uses the current role from the database', async () => {
      const admin = await registerCompany(ctx);
      const member = await addUser(ctx, admin, 'USER');
      await ctx.http().get(`${API}/users`).set(member.auth).expect(403);
      await ctx.prisma.user.update({
        where: { id: member.user.id },
        data: { role: 'ADMIN' },
      });
      await ctx.http().get(`${API}/users`).set(member.auth).expect(200);
    });

    it('stops working as soon as the user is deleted', async () => {
      const admin = await registerCompany(ctx);
      const member = await addUser(ctx, admin);
      await ctx
        .http()
        .delete(`${API}/users/${member.user.id}`)
        .set(admin.auth)
        .expect(204);
      await ctx.http().get(`${API}/auth/me`).set(member.auth).expect(401);
    });

    it('GET /auth/me returns the user and company without the password', async () => {
      const session = await registerCompany(ctx, { companyName: 'Me Co' });
      const res = await ctx
        .http()
        .get(`${API}/auth/me`)
        .set(session.auth)
        .expect(200);
      expect(res.body).toMatchObject({
        id: session.user.id,
        role: 'ADMIN',
        company: { name: 'Me Co' },
      });
      expect(res.body.password).toBeUndefined();
    });
  });

  describe('refresh tokens', () => {
    it('rotates on every use', async () => {
      const session = await registerCompany(ctx);
      const res = await ctx
        .http()
        .post(`${API}/auth/refresh`)
        .send({ refreshToken: session.refreshToken })
        .expect(200);
      expect(res.body.refreshToken).not.toBe(session.refreshToken);
      await ctx
        .http()
        .get(`${API}/auth/me`)
        .set('Authorization', `Bearer ${res.body.accessToken}`)
        .expect(200);
    });

    it('treats re-use of a rotated token as theft and revokes every session', async () => {
      const session = await registerCompany(ctx);
      const rotated = await ctx
        .http()
        .post(`${API}/auth/refresh`)
        .send({ refreshToken: session.refreshToken })
        .expect(200);

      // Replayed well after the rotation (outside the double-submit grace window).
      await ctx.prisma.refreshToken.updateMany({
        where: { replacedById: { not: null } },
        data: { revokedAt: new Date(Date.now() - 60_000) },
      });
      const reuse = await ctx
        .http()
        .post(`${API}/auth/refresh`)
        .send({ refreshToken: session.refreshToken })
        .expect(401);
      expect(reuse.body.code).toBe('REFRESH_TOKEN_REUSED');
      // The legitimately rotated token is now revoked too.
      await ctx
        .http()
        .post(`${API}/auth/refresh`)
        .send({ refreshToken: rotated.body.refreshToken })
        .expect(401);

      const audit = await ctx.prisma.auditLog.findFirst({
        where: { action: 'auth.refresh_token_reuse_detected' },
      });
      expect(audit).not.toBeNull();
    });

    it('a just-rotated token replayed by the same client is rejected without ending the session', async () => {
      const session = await registerCompany(ctx);
      const rotated = await ctx
        .http()
        .post(`${API}/auth/refresh`)
        .send({ refreshToken: session.refreshToken })
        .expect(200);
      const replay = await ctx
        .http()
        .post(`${API}/auth/refresh`)
        .send({ refreshToken: session.refreshToken })
        .expect(401);
      expect(replay.body.code).toBe('INVALID_REFRESH_TOKEN');
      await ctx
        .http()
        .post(`${API}/auth/refresh`)
        .send({ refreshToken: rotated.body.refreshToken })
        .expect(200);
    });

    it('tokens revoked by a password change are dead, not a theft signal', async () => {
      // Regression for a review finding: bulk sign-out made old tokens look stolen.
      await registerCompany(ctx, { email: 'bulk@example.test' });
      const oldDevice = await login(ctx, 'bulk@example.test');
      await ctx
        .http()
        .post(`${API}/auth/change-password`)
        .set(oldDevice.auth)
        .send({
          currentPassword: TEST_PASSWORD,
          newPassword: 'Brand-new-pass1',
        })
        .expect(204);
      const fresh = await login(ctx, 'bulk@example.test', 'Brand-new-pass1');

      const stale = await ctx
        .http()
        .post(`${API}/auth/refresh`)
        .send({ refreshToken: oldDevice.refreshToken })
        .expect(401);
      expect(stale.body.code).toBe('INVALID_REFRESH_TOKEN');
      // The new session is unaffected and nothing was flagged as theft.
      await ctx
        .http()
        .post(`${API}/auth/refresh`)
        .send({ refreshToken: fresh.refreshToken })
        .expect(200);
      expect(
        await ctx.prisma.auditLog.count({
          where: { action: 'auth.refresh_token_reuse_detected' },
        }),
      ).toBe(0);
    });

    it('lets only one of two concurrent refreshes win', async () => {
      const session = await registerCompany(ctx);
      const results = await Promise.all(
        [1, 2].map(() =>
          ctx
            .http()
            .post(`${API}/auth/refresh`)
            .send({ refreshToken: session.refreshToken }),
        ),
      );
      expect(results.map((r) => r.status).sort()).toEqual([200, 401]);
    });

    it('logout invalidates the refresh token without ending other sessions', async () => {
      await registerCompany(ctx, { email: 'multi@example.test' });
      const laptop = await login(ctx, 'multi@example.test');
      const phone = await login(ctx, 'multi@example.test');

      await ctx
        .http()
        .post(`${API}/auth/logout`)
        .set(laptop.auth)
        .send({ refreshToken: laptop.refreshToken })
        .expect(204);
      const replay = await ctx
        .http()
        .post(`${API}/auth/refresh`)
        .send({ refreshToken: laptop.refreshToken })
        .expect(401);
      expect(replay.body.code).toBe('INVALID_REFRESH_TOKEN');
      await ctx
        .http()
        .post(`${API}/auth/refresh`)
        .send({ refreshToken: phone.refreshToken })
        .expect(200);
    });
  });

  describe('change password', () => {
    it('requires the current password, then signs out everywhere', async () => {
      const session = await registerCompany(ctx, {
        email: 'change@example.test',
      });
      await ctx
        .http()
        .post(`${API}/auth/change-password`)
        .set(session.auth)
        .send({ currentPassword: 'Wrong1234', newPassword: 'N3wPassword!' })
        .expect(401);

      await ctx
        .http()
        .post(`${API}/auth/change-password`)
        .set(session.auth)
        .send({ currentPassword: TEST_PASSWORD, newPassword: 'N3wPassword!' })
        .expect(204);

      await ctx
        .http()
        .post(`${API}/auth/refresh`)
        .send({ refreshToken: session.refreshToken })
        .expect(401);
      await ctx
        .http()
        .post(`${API}/auth/login`)
        .send({ email: 'change@example.test', password: TEST_PASSWORD })
        .expect(401);
      await login(ctx, 'change@example.test', 'N3wPassword!');
    });
  });
});

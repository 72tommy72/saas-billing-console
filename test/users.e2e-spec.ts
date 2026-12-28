import { TEST_PASSWORD } from './utils/constants';
import {
  API,
  addUser,
  createPlan,
  createSubscription,
  registerCompany,
} from './utils/factories';
import { createTestApp, resetDatabase, TestContext } from './utils/test-app';

describe('Users & roles (e2e)', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestApp();
  });
  beforeEach(() => resetDatabase(ctx));
  afterAll(() => ctx.app.close());

  const newUser = (overrides: Record<string, unknown> = {}) => ({
    name: 'New Person',
    email: `p-${Math.random().toString(36).slice(2)}@example.test`,
    password: TEST_PASSWORD,
    ...overrides,
  });

  it('maps the legacy API role "member" to USER (previously a 500)', async () => {
    const admin = await registerCompany(ctx);
    const res = await ctx
      .http()
      .post(`${API}/users`)
      .set(admin.auth)
      .send(newUser({ role: 'member' }))
      .expect(201);
    expect(res.body.role).toBe('USER');
    expect(res.body.password).toBeUndefined();
  });

  it('accepts ADMIN/USER and legacy "admin"; never SUPER_ADMIN', async () => {
    const admin = await registerCompany(ctx);
    const a = await ctx
      .http()
      .post(`${API}/users`)
      .set(admin.auth)
      .send(newUser({ role: 'admin' }))
      .expect(201);
    expect(a.body.role).toBe('ADMIN');
    const u = await ctx
      .http()
      .post(`${API}/users`)
      .set(admin.auth)
      .send(newUser())
      .expect(201);
    expect(u.body.role).toBe('USER');
    const sa = await ctx
      .http()
      .post(`${API}/users`)
      .set(admin.auth)
      .send(newUser({ role: 'SUPER_ADMIN' }))
      .expect(400);
    expect(sa.body.code).toBe('VALIDATION_ERROR');
  });

  it('stores new passwords as bcrypt hashes and never returns them', async () => {
    const admin = await registerCompany(ctx);
    const created = await ctx
      .http()
      .post(`${API}/users`)
      .set(admin.auth)
      .send(newUser())
      .expect(201);
    const list = await ctx
      .http()
      .get(`${API}/users`)
      .set(admin.auth)
      .expect(200);
    expect(JSON.stringify(list.body)).not.toMatch(/password|\$2[aby]\$/);
    const stored = await ctx.prisma.user.findUniqueOrThrow({
      where: { id: created.body.id },
      omit: { password: false },
    });
    expect(stored.password).toMatch(/^\$2[aby]\$/);
  });

  it('forbids non-admins from managing users', async () => {
    const admin = await registerCompany(ctx);
    const member = await addUser(ctx, admin);
    const res = await ctx
      .http()
      .get(`${API}/users`)
      .set(member.auth)
      .expect(403);
    expect(res.body.code).toBe('INSUFFICIENT_ROLE');
    await ctx
      .http()
      .post(`${API}/users`)
      .set(member.auth)
      .send(newUser())
      .expect(403);
  });

  it('prevents changing your own role and deleting yourself', async () => {
    const admin = await registerCompany(ctx);
    const self = await ctx
      .http()
      .patch(`${API}/users/${admin.user.id}`)
      .set(admin.auth)
      .send({ role: 'USER' })
      .expect(400);
    expect(self.body.code).toBe('CANNOT_CHANGE_OWN_ROLE');
    const del = await ctx
      .http()
      .delete(`${API}/users/${admin.user.id}`)
      .set(admin.auth)
      .expect(400);
    expect(del.body.code).toBe('CANNOT_DELETE_SELF');
  });

  it('a password reset by an admin signs that user out', async () => {
    const admin = await registerCompany(ctx);
    const member = await addUser(ctx, admin);
    await ctx
      .http()
      .patch(`${API}/users/${member.user.id}`)
      .set(admin.auth)
      .send({ password: 'An0therPass' })
      .expect(200);
    await ctx
      .http()
      .post(`${API}/auth/refresh`)
      .send({ refreshToken: member.refreshToken })
      .expect(401);
  });

  it('protects platform (SUPER_ADMIN) accounts from company admins', async () => {
    const admin = await registerCompany(ctx);
    const member = await addUser(ctx, admin);
    await ctx.prisma.user.update({
      where: { id: member.user.id },
      data: { role: 'SUPER_ADMIN' },
    });
    const res = await ctx
      .http()
      .patch(`${API}/users/${member.user.id}`)
      .set(admin.auth)
      .send({ name: 'Renamed' })
      .expect(403);
    expect(res.body.code).toBe('PROTECTED_ACCOUNT');
  });

  it('maps a duplicate email to 409', async () => {
    const admin = await registerCompany(ctx);
    await ctx
      .http()
      .post(`${API}/users`)
      .set(admin.auth)
      .send(newUser({ email: 'same@example.test' }))
      .expect(201);
    const res = await ctx
      .http()
      .post(`${API}/users`)
      .set(admin.auth)
      .send(newUser({ email: 'same@example.test' }))
      .expect(409);
    expect(res.body.details.fields).toContain('email');
  });

  it('paginates with a cursor', async () => {
    const admin = await registerCompany(ctx);
    for (let i = 0; i < 3; i++)
      await ctx
        .http()
        .post(`${API}/users`)
        .set(admin.auth)
        .send(newUser())
        .expect(201);
    const first = await ctx
      .http()
      .get(`${API}/users?limit=2`)
      .set(admin.auth)
      .expect(200);
    expect(first.body.data).toHaveLength(2);
    expect(first.body.nextCursor).toBeTruthy();
    const second = await ctx
      .http()
      .get(`${API}/users?limit=2&cursor=${first.body.nextCursor}`)
      .set(admin.auth)
      .expect(200);
    expect(second.body.data).toHaveLength(2);
    expect(second.body.nextCursor).toBeNull();
    const ids = [...first.body.data, ...second.body.data].map((u: any) => u.id);
    expect(new Set(ids).size).toBe(4);
    await ctx.http().get(`${API}/users?limit=500`).set(admin.auth).expect(400);
  });

  describe('seat limits (plan entitlement maxUsers)', () => {
    it('blocks new users beyond the plan limit, including concurrent requests', async () => {
      const admin = await registerCompany(ctx);
      const plan = await createPlan(ctx.prisma, { features: { maxUsers: 3 } });
      await createSubscription(ctx.prisma, {
        companyId: admin.user.companyId,
        planId: plan.id,
      });

      // 1 admin exists; 5 concurrent requests may add at most 2 more.
      const results = await Promise.all(
        Array.from({ length: 5 }, () =>
          ctx.http().post(`${API}/users`).set(admin.auth).send(newUser()),
        ),
      );
      expect(results.filter((r) => r.status === 201)).toHaveLength(2);
      const rejected = results.filter((r) => r.status === 403);
      expect(rejected).toHaveLength(3);
      expect(rejected[0].body.code).toBe('PLAN_LIMIT_REACHED');
      expect(
        await ctx.prisma.user.count({
          where: { companyId: admin.user.companyId },
        }),
      ).toBe(3);
    });

    it('does not limit seats when the plan defines no maxUsers', async () => {
      const admin = await registerCompany(ctx);
      for (let i = 0; i < 3; i++)
        await ctx
          .http()
          .post(`${API}/users`)
          .set(admin.auth)
          .send(newUser())
          .expect(201);
    });
  });
});

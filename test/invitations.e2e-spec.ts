import { TEST_PASSWORD } from './utils/constants';
import {
  API,
  addUser,
  createPlan,
  createSubscription,
  login,
  registerCompany,
  Session,
} from './utils/factories';
import { createTestApp, resetDatabase, TestContext } from './utils/test-app';

const NEW_PASSWORD = 'Joined-passw0rd';

describe('Team invitations (e2e)', () => {
  let ctx: TestContext;
  let admin: Session;

  beforeAll(async () => {
    ctx = await createTestApp();
  });
  beforeEach(async () => {
    await resetDatabase(ctx);
    admin = await registerCompany(ctx, { companyName: 'Acme' });
    await ctx.drain();
    ctx.mail.reset();
  });
  afterAll(() => ctx.app.close());

  const invite = (body: Record<string, unknown>, session = admin) =>
    ctx.http().post(`${API}/invitations`).set(session.auth).send(body);

  const linkFor = async (email: string) => {
    await ctx.drain();
    return ctx.mail.tokenFrom(email, '/accept-invitation');
  };

  /** Moves the last send back in time, past the one-minute resend cool-down. */
  const allowResend = (id: string) =>
    ctx.prisma.invitation.update({
      where: { id },
      data: { lastSentAt: new Date(Date.now() - 120_000) },
    });

  /** A plan with `maxUsers` that the admin's company is subscribed to. */
  const limitSeats = async (maxUsers: number) => {
    const plan = await createPlan(ctx.prisma, {
      features: { maxUsers, auditLog: true },
    });
    await createSubscription(ctx.prisma, {
      companyId: admin.user.companyId,
      planId: plan.id,
    });
  };

  it('invites by email; the invitee chooses a password and is signed in', async () => {
    const created = await invite({
      email: 'New.Person@Example.test',
      name: 'New Person',
      role: 'ADMIN',
    }).expect(201);
    expect(created.body).toMatchObject({
      email: 'new.person@example.test',
      role: 'ADMIN',
      status: 'PENDING',
      invitedBy: { id: admin.user.id },
    });
    expect(JSON.stringify(created.body)).not.toMatch(/token/i);

    const token = await linkFor('new.person@example.test');
    const mail = ctx.mail.to('new.person@example.test')[0];
    expect(mail.subject).toBe("You're invited to join Acme on SaaS Billing");
    expect(mail.text).toContain('as an admin');

    const preview = await ctx
      .http()
      .post(`${API}/invitations/preview`)
      .send({ token })
      .expect(200);
    expect(preview.body).toMatchObject({
      email: 'new.person@example.test',
      role: 'ADMIN',
      companyName: 'Acme',
      invitedByName: 'Admin User',
    });

    const accepted = await ctx
      .http()
      .post(`${API}/invitations/accept`)
      .send({ token, name: 'New Person', password: NEW_PASSWORD })
      .expect(201);
    expect(accepted.body.user).toMatchObject({
      email: 'new.person@example.test',
      role: 'ADMIN',
      companyId: admin.user.companyId,
    });
    const me = await ctx
      .http()
      .get(`${API}/auth/me`)
      .set({ Authorization: `Bearer ${accepted.body.accessToken}` })
      .expect(200);
    expect(me.body.emailVerified).toBe(true); // the link proved the address
    await login(ctx, 'new.person@example.test', NEW_PASSWORD);

    // Single use.
    const again = await ctx
      .http()
      .post(`${API}/invitations/accept`)
      .send({ token, name: 'Someone', password: NEW_PASSWORD })
      .expect(400);
    expect(again.body.code).toBe('INVALID_OR_EXPIRED_INVITATION');
    const list = await ctx
      .http()
      .get(`${API}/invitations`)
      .set(admin.auth)
      .expect(200);
    expect(list.body.data[0]).toMatchObject({ status: 'ACCEPTED' });
    expect(
      await ctx.prisma.auditLog.count({
        where: {
          action: { in: ['invitation.created', 'invitation.accepted'] },
        },
      }),
    ).toBe(2);
  });

  it('refuses duplicates and addresses that already have an account', async () => {
    await invite({ email: 'dup@example.test' }).expect(201);
    const pending = await invite({ email: 'dup@example.test' }).expect(409);
    expect(pending.body.code).toBe('INVITATION_ALREADY_PENDING');
    expect(pending.body.details.invitationId).toEqual(expect.any(String));

    const member = await addUser(ctx, admin);
    const registered = await invite({ email: member.user.email }).expect(409);
    expect(registered.body.code).toBe('EMAIL_ALREADY_REGISTERED');
  });

  it('pending invitations hold seats for invites and direct adds', async () => {
    await limitSeats(2); // the admin + one more
    await invite({ email: 'first@example.test' }).expect(201);

    const ent = await ctx
      .http()
      .get(`${API}/entitlements`)
      .set(admin.auth)
      .expect(200);
    expect(ent.body.usage).toEqual({ users: 1, pendingInvitations: 1 });

    const full = await invite({ email: 'second@example.test' }).expect(403);
    expect(full.body).toMatchObject({
      code: 'PLAN_LIMIT_REACHED',
      details: { max: 2, current: 1, pendingInvitations: 1 },
    });
    await ctx
      .http()
      .post(`${API}/users`)
      .set(admin.auth)
      .send({
        name: 'Direct Add',
        email: 'direct@example.test',
        password: TEST_PASSWORD,
      })
      .expect(403);

    // Adding the invited person directly reuses their invitation's seat.
    await ctx
      .http()
      .post(`${API}/users`)
      .set(admin.auth)
      .send({
        name: 'First Person',
        email: 'first@example.test',
        password: TEST_PASSWORD,
      })
      .expect(201);
    await ctx.prisma.user.delete({ where: { email: 'first@example.test' } });
    await ctx.prisma.invitation.updateMany({
      where: { email: 'first@example.test' },
      data: { status: 'PENDING' },
    });

    // Accepting uses the seat the invitation was holding.
    await ctx
      .http()
      .post(`${API}/invitations/accept`)
      .send({
        token: await linkFor('first@example.test'),
        name: 'First Person',
        password: NEW_PASSWORD,
      })
      .expect(201);
  });

  it('only one of two concurrent invitations can take the last seat', async () => {
    await limitSeats(2);
    const results = await Promise.all(
      ['a@example.test', 'b@example.test', 'c@example.test'].map((email) =>
        invite({ email }),
      ),
    );
    expect(results.map((r) => r.status).sort()).toEqual([201, 403, 403]);
  });

  it('resend issues a new link and fresh expiry; revoke kills the link', async () => {
    const created = await invite({ email: 'again@example.test' }).expect(201);
    const first = await linkFor('again@example.test');

    const tooSoon = await ctx
      .http()
      .post(`${API}/invitations/${created.body.id}/resend`)
      .set(admin.auth)
      .expect(429);
    expect(tooSoon.body.code).toBe('INVITATION_RESEND_TOO_SOON');
    await allowResend(created.body.id);
    const resent = await ctx
      .http()
      .post(`${API}/invitations/${created.body.id}/resend`)
      .set(admin.auth)
      .expect(200);
    expect(new Date(resent.body.expiresAt).getTime()).toBeGreaterThanOrEqual(
      new Date(created.body.expiresAt).getTime(),
    );
    const second = await linkFor('again@example.test');
    expect(second).not.toBe(first);
    await ctx
      .http()
      .post(`${API}/invitations/preview`)
      .send({ token: first })
      .expect(400);

    await ctx
      .http()
      .delete(`${API}/invitations/${created.body.id}`)
      .set(admin.auth)
      .expect(204);
    await ctx
      .http()
      .post(`${API}/invitations/accept`)
      .send({ token: second, name: 'Too Late', password: NEW_PASSWORD })
      .expect(400);
    const notPending = await ctx
      .http()
      .post(`${API}/invitations/${created.body.id}/resend`)
      .set(admin.auth)
      .expect(409);
    expect(notPending.body.code).toBe('INVITATION_NOT_PENDING');

    const revoked = await ctx
      .http()
      .get(`${API}/invitations?status=revoked`)
      .set(admin.auth)
      .expect(200);
    expect(revoked.body.data).toHaveLength(1);
  });

  it('expired invitations stop working, free their seat, and can be resent', async () => {
    await limitSeats(2);
    const created = await invite({ email: 'late@example.test' }).expect(201);
    const token = await linkFor('late@example.test');
    await ctx.prisma.invitation.update({
      where: { id: created.body.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });

    await ctx
      .http()
      .post(`${API}/invitations/accept`)
      .send({ token, name: 'Late Person', password: NEW_PASSWORD })
      .expect(400);
    const expired = await ctx
      .http()
      .get(`${API}/invitations?status=expired`)
      .set(admin.auth)
      .expect(200);
    expect(expired.body.data[0]).toMatchObject({
      id: created.body.id,
      status: 'EXPIRED',
    });

    // Its seat is free again, so someone else can be invited...
    const other = await invite({ email: 'other@example.test' }).expect(201);
    await allowResend(created.body.id);
    // ...and reviving the expired one would now exceed the plan.
    await ctx
      .http()
      .post(`${API}/invitations/${created.body.id}/resend`)
      .set(admin.auth)
      .expect(403);
    await ctx
      .http()
      .delete(`${API}/invitations/${other.body.id}`)
      .set(admin.auth)
      .expect(204);
    await ctx
      .http()
      .post(`${API}/invitations/${created.body.id}/resend`)
      .set(admin.auth)
      .expect(200);
    // A new invitation for an address with only an expired one replaces it.
    await ctx.prisma.invitation.update({
      where: { id: created.body.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    await invite({ email: 'late@example.test' }).expect(201);
    const old = await ctx.prisma.invitation.findUniqueOrThrow({
      where: { id: created.body.id },
    });
    expect(old.status).toBe('REVOKED');
  });

  it('if the plan shrank, the first acceptance wins and the next is refused', async () => {
    // Both invited while the company had no seat limit...
    await invite({ email: 'one@example.test' }).expect(201);
    await invite({ email: 'two@example.test' }).expect(201);
    // ...then it subscribed to a 2-seat plan: only one of them fits.
    await limitSeats(2);
    await ctx
      .http()
      .post(`${API}/invitations/accept`)
      .send({
        token: await linkFor('one@example.test'),
        name: 'One Person',
        password: NEW_PASSWORD,
      })
      .expect(201);
    const refused = await ctx
      .http()
      .post(`${API}/invitations/accept`)
      .send({
        token: await linkFor('two@example.test'),
        name: 'Two Person',
        password: NEW_PASSWORD,
      })
      .expect(403);
    expect(refused.body.code).toBe('PLAN_LIMIT_REACHED');
  });

  it('a link can be accepted once, even concurrently', async () => {
    await invite({ email: 'race@example.test' }).expect(201);
    const token = await linkFor('race@example.test');
    const results = await Promise.all(
      [1, 2].map(() =>
        ctx
          .http()
          .post(`${API}/invitations/accept`)
          .send({ token, name: 'Race Person', password: NEW_PASSWORD }),
      ),
    );
    expect(results.map((r) => r.status).sort()).toEqual([201, 400]);
    expect(
      await ctx.prisma.user.count({ where: { email: 'race@example.test' } }),
    ).toBe(1);
  });

  it('refuses accepting when the address was registered meanwhile, or the company is deactivated', async () => {
    await invite({ email: 'taken@example.test' }).expect(201);
    const token = await linkFor('taken@example.test');
    // Written directly (a race with another flow): the normal sign-up path would
    // already have retired the invitation (see the test above).
    const other = await registerCompany(ctx);
    await ctx.prisma.user.create({
      data: {
        email: 'taken@example.test',
        password: 'x',
        companyId: other.user.companyId,
      },
    });
    const taken = await ctx
      .http()
      .post(`${API}/invitations/accept`)
      .send({ token, name: 'Taken Person', password: NEW_PASSWORD })
      .expect(409);
    expect(taken.body.code).toBe('EMAIL_ALREADY_REGISTERED');

    await invite({ email: 'closed@example.test' }).expect(201);
    const closedToken = await linkFor('closed@example.test');
    await ctx.prisma.company.update({
      where: { id: admin.user.companyId },
      data: { deletedAt: new Date() },
    });
    await ctx
      .http()
      .post(`${API}/invitations/preview`)
      .send({ token: closedToken })
      .expect(400);
    await ctx
      .http()
      .post(`${API}/invitations/accept`)
      .send({
        token: closedToken,
        name: 'Closed Person',
        password: NEW_PASSWORD,
      })
      .expect(400);
  });

  it('an invitation whose address signs up elsewhere is retired and frees its seat', async () => {
    await limitSeats(2);
    const created = await invite({ email: 'wanderer@example.test' }).expect(
      201,
    );
    await registerCompany(ctx, { email: 'wanderer@example.test' });
    const list = await ctx
      .http()
      .get(`${API}/invitations`)
      .set(admin.auth)
      .expect(200);
    expect(list.body.data[0]).toMatchObject({
      id: created.body.id,
      status: 'REVOKED',
    });
    await invite({ email: 'next@example.test' }).expect(201);
  });

  it('caps invitation emails per company per day', async () => {
    await ctx.prisma.auditLog.createMany({
      data: Array.from({ length: 100 }, () => ({
        companyId: admin.user.companyId,
        actorType: 'USER' as const,
        action: 'invitation.created',
        entityType: 'Invitation',
      })),
    });
    const res = await invite({ email: 'one-too-many@example.test' }).expect(
      429,
    );
    expect(res.body.code).toBe('INVITATION_DAILY_LIMIT');
  });

  it('is tenant-scoped and ADMIN-only', async () => {
    const created = await invite({ email: 'mine@example.test' }).expect(201);
    const outsider = await registerCompany(ctx);
    const member = await addUser(ctx, admin);

    const theirs = await ctx
      .http()
      .get(`${API}/invitations`)
      .set(outsider.auth)
      .expect(200);
    expect(theirs.body.data).toEqual([]);
    // Requests are built lazily: supertest binds a server as soon as one is created.
    for (const request of [
      () =>
        ctx
          .http()
          .post(`${API}/invitations/${created.body.id}/resend`)
          .set(outsider.auth),
      () =>
        ctx
          .http()
          .delete(`${API}/invitations/${created.body.id}`)
          .set(outsider.auth),
    ]) {
      const res = await request().expect(404);
      expect(res.body.code).toBe('INVITATION_NOT_FOUND');
    }
    await invite({ email: 'x@example.test' }, member).expect(403);
    await ctx.http().get(`${API}/invitations`).set(member.auth).expect(403);
    // SUPER_ADMIN cannot be granted by invitation either.
    await invite({ email: 'root@example.test', role: 'SUPER_ADMIN' }).expect(
      400,
    );
  });
});

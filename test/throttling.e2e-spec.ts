import type { TestContext } from './utils/test-app';

/**
 * Uses its own app instance with a tiny auth limit. The env vars must be set before
 * AppModule is imported, hence the dynamic imports.
 */
describe('Rate limiting (e2e)', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    process.env.AUTH_THROTTLE_LIMIT = '3';
    process.env.THROTTLE_LIMIT = '50';
    const { createTestApp, resetDatabase } = await import('./utils/test-app');
    ctx = await createTestApp();
    await resetDatabase(ctx);
  });
  afterAll(() => ctx.app.close());

  it('limits credential endpoints far more strictly than the rest of the API', async () => {
    const attempts: { status: number; body: any }[] = [];
    for (let i = 0; i < 4; i++) {
      attempts.push(
        await ctx
          .http()
          .post('/api/v1/auth/login')
          .send({ email: 'x@example.test', password: 'Wrong1234' }),
      );
    }
    expect(attempts.map((r) => r.status)).toEqual([401, 401, 401, 429]);
    expect(attempts[3].body.statusCode).toBe(429);

    // Ordinary endpoints use the higher general limit.
    for (let i = 0; i < 5; i++)
      await ctx.http().get('/api/v1/plans').expect(200);
  });

  it('never rate-limits Stripe webhooks or health checks', async () => {
    for (let i = 0; i < 60; i++) await ctx.http().get('/health').expect(200);
    // Unsigned deliveries are rejected with 400 by signature checks, never 429.
    for (let i = 0; i < 60; i++) {
      await ctx
        .http()
        .post('/api/v1/webhooks/stripe')
        .set('Content-Type', 'application/json')
        .send('{}')
        .expect(400);
    }
  });
});

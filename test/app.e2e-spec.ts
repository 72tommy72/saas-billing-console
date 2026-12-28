import { API } from './utils/factories';
import { createTestApp, resetDatabase, TestContext } from './utils/test-app';

describe('App / HTTP stack (e2e)', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestApp();
  });
  beforeEach(() => resetDatabase(ctx));
  afterAll(() => ctx.app.close());

  it('GET / still answers "Hello World!" (backward compatibility)', () =>
    ctx.http().get('/').expect(200).expect('Hello World!'));

  it('GET /health reports the database as up', async () => {
    const res = await ctx.http().get('/health').expect(200);
    expect(res.body).toMatchObject({
      status: 'ok',
      checks: { database: 'up' },
    });
  });

  it('assigns a request id, and honours a well-formed incoming one', async () => {
    const generated = await ctx.http().get('/health');
    expect(generated.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);

    const echoed = await ctx
      .http()
      .get('/health')
      .set('x-request-id', 'client-trace-12345');
    expect(echoed.headers['x-request-id']).toBe('client-trace-12345');

    const rejected = await ctx
      .http()
      .get('/health')
      .set('x-request-id', 'bad id with spaces');
    expect(rejected.headers['x-request-id']).not.toBe('bad id with spaces');
  });

  it('sends security headers and hides the framework', async () => {
    const res = await ctx.http().get('/health');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('allows CORS only from the configured frontend origin', async () => {
    const allowed = await ctx
      .http()
      .options(`${API}/plans`)
      .set('Origin', 'http://localhost:5173')
      .set('Access-Control-Request-Method', 'GET');
    expect(allowed.headers['access-control-allow-origin']).toBe(
      'http://localhost:5173',
    );

    const denied = await ctx
      .http()
      .options(`${API}/plans`)
      .set('Origin', 'https://evil.example')
      .set('Access-Control-Request-Method', 'GET');
    expect(denied.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('returns the standard error envelope for unknown routes', async () => {
    const res = await ctx.http().get(`${API}/does-not-exist`).expect(404);
    expect(res.body).toMatchObject({ statusCode: 404, error: 'Not Found' });
    expect(res.body.requestId).toBeDefined();
    expect(res.body.path).toBe(`${API}/does-not-exist`);
  });

  it('the removed POST /payments endpoint no longer exists', async () => {
    await ctx
      .http()
      .post(`${API}/payments`)
      .send({
        stripePaymentId: 'pi_x',
        companyId: '00000000-0000-0000-0000-000000000000',
        amount: 1,
        currency: 'usd',
        status: 'succeeded',
      })
      .expect(404);
    expect(await ctx.prisma.payment.count()).toBe(0);
  });
});

import { Role } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { TEST_PASSWORD } from './utils/constants';
import type { TestContext } from './utils/test-app';

/**
 * REQUIRE_SUPER_ADMIN_MFA=false. Uses its own app instance: the env var must be set
 * before AppModule is imported, hence the dynamic imports.
 */
describe('SUPER_ADMIN without required two-factor (e2e)', () => {
  let ctx: TestContext;
  let factories: typeof import('./utils/factories');

  beforeAll(async () => {
    process.env.REQUIRE_SUPER_ADMIN_MFA = 'false';
    const { createTestApp, resetDatabase } = await import('./utils/test-app');
    factories = await import('./utils/factories');
    ctx = await createTestApp();
    await resetDatabase(ctx);
  });
  afterAll(() => ctx.app.close());

  it('lets an operator without two-factor use the admin API', async () => {
    const company = await ctx.prisma.company.create({
      data: { name: 'Ops', email: 'ops@example.test' },
    });
    await ctx.prisma.user.create({
      data: {
        email: 'root@example.test',
        password: await bcrypt.hash(TEST_PASSWORD, 10),
        role: Role.SUPER_ADMIN,
        companyId: company.id,
      },
    });
    const root = await factories.login(ctx, 'root@example.test');
    await ctx
      .http()
      .get(`${factories.API}/admin/metrics`)
      .set(root.auth)
      .expect(200);
  });
});

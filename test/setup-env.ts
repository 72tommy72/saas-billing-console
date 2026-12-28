// Runs before every e2e test file (jest `setupFiles`), before the app is imported.
import { TEST_WEBHOOK_SECRET } from './utils/constants';

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL ??=
  'postgresql://postgres:postgres@localhost:5432/saas_test';

// The e2e suite truncates every table: refuse to run against anything but a test DB.
const databaseName = new URL(process.env.DATABASE_URL).pathname.replace(
  '/',
  '',
);
if (!/test/i.test(databaseName)) {
  throw new Error(
    `Refusing to run e2e tests against database "${databaseName}": its name must contain "test".`,
  );
}

process.env.JWT_ACCESS_SECRET ??= 'e2e-test-secret-0123456789-abcdefghijklmnop';
process.env.MFA_ENCRYPTION_KEY ??= 'e2e-mfa-key-0123456789-abcdefghijklmnopqrs';
process.env.STRIPE_SECRET_KEY ??= 'sk_test_e2e_not_a_real_key';
process.env.STRIPE_WEBHOOK_SECRET = TEST_WEBHOOK_SECRET;
process.env.FRONTEND_URL ??= 'http://localhost:5173';
process.env.BCRYPT_ROUNDS ??= '10';
process.env.THROTTLE_LIMIT ??= '100000';
process.env.AUTH_THROTTLE_LIMIT ??= '100000';
process.env.LOG_LEVEL ??= 'error';
process.env.SWAGGER_ENABLED ??= 'false';

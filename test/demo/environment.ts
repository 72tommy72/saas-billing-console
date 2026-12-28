import { randomBytes } from 'node:crypto';

/** Intentionally fixed local-only ports and a disposable database. Never use a production .env. */
export const demoApi = 'http://127.0.0.1:3099';
export const demoConsole = 'http://localhost:5173';
export function demoEnvironment() {
  const database = new URL(
    process.env.DEMO_DATABASE_URL ??
      'postgresql://billing:billing@127.0.0.1:54329/saas_demo',
  );
  if (
    !['postgres:', 'postgresql:'].includes(database.protocol) ||
    !['localhost', '127.0.0.1'].includes(database.hostname) ||
    database.pathname !== '/saas_demo'
  ) {
    throw new Error(
      'The simulator requires a local PostgreSQL database named saas_demo.',
    );
  }
  return {
    ...process.env,
    NODE_ENV: 'development',
    DATABASE_URL: database.href,
    PORT: '3099',
    FRONTEND_URL: demoConsole,
    JWT_ACCESS_SECRET: randomBytes(48).toString('base64url'),
    MFA_ENCRYPTION_KEY: randomBytes(48).toString('base64url'),
    STRIPE_SECRET_KEY: 'sk_test_local_simulator',
    STRIPE_WEBHOOK_SECRET: `whsec_${randomBytes(32).toString('hex')}`,
    SMTP_URL: '',
    SENTRY_DSN: '',
    LOG_LEVEL: 'log',
    BCRYPT_ROUNDS: '10',
  };
}

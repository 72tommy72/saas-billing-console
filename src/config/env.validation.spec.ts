import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseEnv } from 'node:util';
import {
  envValidationSchema,
  EXAMPLE_SECRET_PLACEHOLDERS,
} from './env.validation';

const valid = {
  DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
  JWT_ACCESS_SECRET: 'x'.repeat(32),
  STRIPE_SECRET_KEY: 'sk_test_123',
  STRIPE_WEBHOOK_SECRET: 'whsec_123',
  FRONTEND_URL: 'https://app.example.com',
  MFA_ENCRYPTION_KEY: 'k'.repeat(32),
};

const validate = (env: Record<string, unknown>) =>
  envValidationSchema.validate(env, { allowUnknown: true, abortEarly: false });

describe('environment validation', () => {
  it('accepts a minimal valid environment and applies safe defaults', () => {
    const { error, value } = validate(valid);
    expect(error).toBeUndefined();
    expect(value).toMatchObject({
      NODE_ENV: 'development',
      PORT: 3000,
      JWT_ACCESS_TTL: '15m',
      BCRYPT_ROUNDS: 12,
      LOG_FORMAT: 'pretty',
      AUTH_THROTTLE_LIMIT: 10,
      PASSWORD_RESET_TTL_MINUTES: 30,
      EMAIL_VERIFICATION_TTL_HOURS: 48,
      INVITATION_TTL_DAYS: 7,
      REQUIRE_SUPER_ADMIN_MFA: true,
      MAIL_FROM: 'no-reply@localhost',
    });
  });

  it('requires MAIL_FROM once SMTP is configured', () => {
    const smtp = { ...valid, SMTP_URL: 'smtps://u:p@smtp.example.com:465' };
    expect(validate(smtp).error?.details.map((d) => d.path[0])).toContain(
      'MAIL_FROM',
    );
    expect(
      validate({ ...smtp, MAIL_FROM: 'Billing <billing@example.com>' }).error,
    ).toBeUndefined();
  });

  it('defaults to JSON logs in production', () => {
    expect(
      validate({ ...valid, NODE_ENV: 'production' }).value.LOG_FORMAT,
    ).toBe('json');
  });

  it.each([
    ['JWT_ACCESS_SECRET', 'too-short'], // 9 characters, like the secret found in the audit
    ['STRIPE_SECRET_KEY', '51PABUxP4Zrw'], // key without sk_ prefix
    ['STRIPE_WEBHOOK_SECRET', 'secret'],
    ['DATABASE_URL', 'mysql://localhost/db'],
    ['FRONTEND_URL', 'not a url'],
    ['BCRYPT_ROUNDS', 9],
    ['MFA_ENCRYPTION_KEY', 'short-key'],
    ['SMTP_URL', 'http://mail.example.com'],
  ])('rejects an invalid %s', (key, bad) => {
    const { error } = validate({ ...valid, [key]: bad });
    expect(error?.details.map((d) => d.path[0])).toContain(key);
  });

  it('reports every missing variable at once', () => {
    const { error } = validate({});
    expect(
      error?.details
        .map((d) => d.path[0])
        .filter(Boolean)
        .sort(),
    ).toEqual(
      [
        'DATABASE_URL',
        'FRONTEND_URL',
        'JWT_ACCESS_SECRET',
        'MFA_ENCRYPTION_KEY',
        'STRIPE_SECRET_KEY',
        'STRIPE_WEBHOOK_SECRET',
      ].sort(),
    );
  });

  it('does not require Stripe keys when Paymob is the provider', () => {
    const paymob = {
      DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
      JWT_ACCESS_SECRET: 'x'.repeat(32),
      MFA_ENCRYPTION_KEY: 'k'.repeat(32),
      FRONTEND_URL: 'https://app.example.com',
      PAYMENT_PROVIDER: 'paymob',
      PAYMOB_SECRET_KEY: 'egy_sk_test_123',
      PAYMOB_PUBLIC_KEY: 'egy_pk_test_123',
      PAYMOB_HMAC_SECRET: 'hmac',
      PAYMOB_INTEGRATION_IDS: '4569876,4569877',
      PAYMOB_CURRENCY: 'EGP',
      API_PUBLIC_URL: 'https://api.example.com',
    };
    const { error, value } = validate(paymob);
    expect(error).toBeUndefined();
    expect(value.PAYMENT_PROVIDER).toBe('paymob');
  });

  it('names the Paymob settings that are still missing', () => {
    const { error } = validate({
      ...valid,
      PAYMENT_PROVIDER: 'paymob',
      PAYMOB_SECRET_KEY: 'egy_sk_test_123',
    });
    const paths = error?.details.map((d) => d.path[0]);
    expect(paths).toEqual(
      expect.arrayContaining([
        'PAYMOB_PUBLIC_KEY',
        'PAYMOB_HMAC_SECRET',
        'PAYMOB_INTEGRATION_IDS',
        'PAYMOB_CURRENCY',
        'API_PUBLIC_URL',
      ]),
    );
  });

  it('rejects a Paymob Integration ID list that is not numeric', () => {
    const { error } = validate({
      ...valid,
      PAYMENT_PROVIDER: 'paymob',
      PAYMOB_SECRET_KEY: 'egy_sk_test_123',
      PAYMOB_PUBLIC_KEY: 'egy_pk_test_123',
      PAYMOB_HMAC_SECRET: 'hmac',
      PAYMOB_INTEGRATION_IDS: 'cards',
      PAYMOB_CURRENCY: 'EGP',
      API_PUBLIC_URL: 'https://api.example.com',
    });
    expect(error?.details.map((d) => d.path[0])).toContain(
      'PAYMOB_INTEGRATION_IDS',
    );
  });

  it('treats an empty DEFAULT_MAX_USERS as "not set" (unlimited)', () => {
    const { error, value } = validate({ ...valid, DEFAULT_MAX_USERS: '' });
    expect(error).toBeUndefined();
    expect(value.DEFAULT_MAX_USERS).toBeUndefined();
  });

  it('rejects the .env.example placeholder secrets', () => {
    for (const key of ['JWT_ACCESS_SECRET', 'MFA_ENCRYPTION_KEY']) {
      for (const placeholder of EXAMPLE_SECRET_PLACEHOLDERS) {
        const { error } = validate({ ...valid, [key]: placeholder });
        expect(error?.details[0].message).toContain('placeholder');
      }
    }
  });

  it('accepts .env.example as shipped once the two secrets are generated', () => {
    // Regression: `DEFAULT_MAX_USERS=` (empty) in .env.example used to stop the app.
    const example = parseEnv(
      readFileSync(join(__dirname, '../../.env.example'), 'utf8'),
    );
    const asShipped = validate(example);
    expect(asShipped.error?.details.map((d) => d.path[0]).sort()).toEqual([
      'JWT_ACCESS_SECRET',
      'MFA_ENCRYPTION_KEY',
    ]);

    const { error } = validate({
      ...example,
      JWT_ACCESS_SECRET: 'j'.repeat(48),
      MFA_ENCRYPTION_KEY: 'm'.repeat(48),
    });
    expect(error).toBeUndefined();
  });
});

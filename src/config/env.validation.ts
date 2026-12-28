import * as Joi from 'joi';

/**
 * Every environment variable the application reads, validated once at boot.
 * The app refuses to start when a required variable is missing or malformed.
 */
export interface EnvVars {
  NODE_ENV: 'development' | 'production' | 'test';
  PORT: number;
  DATABASE_URL: string;
  JWT_ACCESS_SECRET: string;
  JWT_ACCESS_TTL: string;
  JWT_REFRESH_TTL_DAYS: number;
  BCRYPT_ROUNDS: number;
  /** Which provider takes card payments: stripe (original) or paymob (Egypt). */
  PAYMENT_PROVIDER: 'stripe' | 'paymob';
  STRIPE_SECRET_KEY?: string;
  STRIPE_WEBHOOK_SECRET?: string;
  /** Public origin of this API, where the provider posts callbacks. */
  API_PUBLIC_URL: string;
  PAYMOB_API_BASE: string;
  PAYMOB_CHECKOUT_BASE: string;
  PAYMOB_SECRET_KEY?: string;
  PAYMOB_PUBLIC_KEY?: string;
  PAYMOB_HMAC_SECRET?: string;
  PAYMOB_INTEGRATION_IDS?: string;
  PAYMOB_CURRENCY?: string;
  STRIPE_ALLOW_PROMOTION_CODES: boolean;
  STRIPE_AUTOMATIC_TAX: boolean;
  FRONTEND_URL: string;
  CORS_ORIGINS: string;
  TRUST_PROXY: boolean;
  THROTTLE_TTL_MS: number;
  THROTTLE_LIMIT: number;
  AUTH_THROTTLE_LIMIT: number;
  LOG_FORMAT: 'json' | 'pretty';
  LOG_LEVEL: 'error' | 'warn' | 'log' | 'debug' | 'verbose';
  SWAGGER_ENABLED: boolean;
  SENTRY_DSN?: string;
  DEFAULT_MAX_USERS?: number;
  WEBHOOK_STALE_LOCK_MINUTES: number;
  APP_NAME: string;
  SMTP_URL?: string;
  MAIL_FROM: string;
  PASSWORD_RESET_TTL_MINUTES: number;
  EMAIL_VERIFICATION_TTL_HOURS: number;
  INVITATION_TTL_DAYS: number;
  MFA_ENCRYPTION_KEY: string;
  REQUIRE_SUPER_ADMIN_MFA: boolean;
}

/** The placeholders shipped in .env.example: they must be replaced, never used. */
export const EXAMPLE_SECRET_PLACEHOLDERS = [
  'replace-with-at-least-32-random-characters',
  'replace-with-another-32-plus-random-characters',
];

const GENERATE_HINT =
  "generate one with: node -e \"console.log(require('crypto').randomBytes(48).toString('base64url'))\"";

export const envValidationSchema = Joi.object<EnvVars>({
  NODE_ENV: Joi.string()
    .valid('development', 'production', 'test')
    .default('development'),
  PORT: Joi.number().port().default(3000),
  DATABASE_URL: Joi.string()
    .pattern(/^postgres(ql)?:\/\//)
    .required()
    .messages({
      'string.pattern.base': 'DATABASE_URL must be a postgresql:// URL',
    }),
  JWT_ACCESS_SECRET: Joi.string()
    .min(32)
    .invalid(...EXAMPLE_SECRET_PLACEHOLDERS)
    .required()
    .messages({
      'any.invalid': `JWT_ACCESS_SECRET is still the .env.example placeholder; ${GENERATE_HINT}`,
    }),
  JWT_ACCESS_TTL: Joi.string()
    .pattern(/^\d+[smhd]$/)
    .default('15m'),
  JWT_REFRESH_TTL_DAYS: Joi.number().integer().min(1).max(90).default(7),
  BCRYPT_ROUNDS: Joi.number().integer().min(10).max(15).default(12),
  // Exactly one provider is active, and only that provider's credentials are
  // required, so a deployment never needs keys it cannot obtain.
  STRIPE_SECRET_KEY: Joi.string()
    .pattern(/^(sk|rk)_(test|live)_/)
    .messages({
      'string.pattern.base':
        'STRIPE_SECRET_KEY must start with sk_test_, sk_live_, rk_test_ or rk_live_',
    })
    .when('PAYMENT_PROVIDER', { is: 'paymob', otherwise: Joi.required() }),
  STRIPE_WEBHOOK_SECRET: Joi.string()
    .pattern(/^whsec_/)
    .messages({
      'string.pattern.base': 'STRIPE_WEBHOOK_SECRET must start with whsec_',
    })
    .when('PAYMENT_PROVIDER', { is: 'paymob', otherwise: Joi.required() }),
  PAYMENT_PROVIDER: Joi.string().valid('stripe', 'paymob').default('stripe'),
  /** Paymob posts its callback here, so it must be reachable from the internet. */
  API_PUBLIC_URL: Joi.string()
    .uri({ scheme: ['http', 'https'] })
    .allow('')
    .when('PAYMENT_PROVIDER', { is: 'paymob', then: Joi.required() }),
  PAYMOB_API_BASE: Joi.string()
    .uri({ scheme: ['https'] })
    .default('https://accept.paymob.com'),
  PAYMOB_CHECKOUT_BASE: Joi.string()
    .uri({ scheme: ['https'] })
    .default('https://eg.checkout.paymob.com/'),
  PAYMOB_SECRET_KEY: Joi.string().when('PAYMENT_PROVIDER', {
    is: 'paymob',
    then: Joi.required(),
  }),
  PAYMOB_PUBLIC_KEY: Joi.string().when('PAYMENT_PROVIDER', {
    is: 'paymob',
    then: Joi.required(),
  }),
  PAYMOB_HMAC_SECRET: Joi.string().when('PAYMENT_PROVIDER', {
    is: 'paymob',
    then: Joi.required(),
  }),
  PAYMOB_INTEGRATION_IDS: Joi.string()
    .pattern(/^\s*\d+\s*(,\s*\d+\s*)*$/)
    .messages({
      'string.pattern.base':
        'PAYMOB_INTEGRATION_IDS must be one or more numeric Integration IDs separated by commas',
    })
    .when('PAYMENT_PROVIDER', { is: 'paymob', then: Joi.required() }),
  PAYMOB_CURRENCY: Joi.string()
    .pattern(/^[a-zA-Z]{3}$/)
    .messages({
      'string.pattern.base': 'PAYMOB_CURRENCY must be a 3-letter ISO code',
    })
    .when('PAYMENT_PROVIDER', { is: 'paymob', then: Joi.required() }),
  STRIPE_ALLOW_PROMOTION_CODES: Joi.boolean().default(false),
  STRIPE_AUTOMATIC_TAX: Joi.boolean().default(false),
  FRONTEND_URL: Joi.string()
    .uri({ scheme: ['http', 'https'] })
    .required(),
  CORS_ORIGINS: Joi.string().allow('').default(''),
  TRUST_PROXY: Joi.boolean().default(false),
  THROTTLE_TTL_MS: Joi.number().integer().min(1000).default(60_000),
  THROTTLE_LIMIT: Joi.number().integer().min(1).default(100),
  AUTH_THROTTLE_LIMIT: Joi.number().integer().min(1).default(10),
  LOG_FORMAT: Joi.string()
    .valid('json', 'pretty')
    .when('NODE_ENV', {
      is: 'production',
      then: Joi.string().default('json'),
      otherwise: Joi.string().default('pretty'),
    }),
  LOG_LEVEL: Joi.string()
    .valid('error', 'warn', 'log', 'debug', 'verbose')
    .default('log'),
  SWAGGER_ENABLED: Joi.boolean().default(true),
  SENTRY_DSN: Joi.string().uri().allow('').optional(),
  // `.empty('')`: an empty value in .env means "not set" (unlimited), not "invalid".
  DEFAULT_MAX_USERS: Joi.number().integer().min(1).empty('').optional(),
  WEBHOOK_STALE_LOCK_MINUTES: Joi.number().integer().min(1).default(5),
  /** Shown in email subjects and as the issuer in authenticator apps. */
  APP_NAME: Joi.string().trim().min(1).max(60).default('SaaS Billing'),
  /** e.g. smtps://user:app-password@smtp.example.com:465. Empty = emails are only logged. */
  SMTP_URL: Joi.string()
    .uri({ scheme: ['smtp', 'smtps'] })
    .allow('')
    .optional(),
  MAIL_FROM: Joi.string()
    .trim()
    .max(200)
    .pattern(/@/)
    .when('SMTP_URL', {
      is: Joi.string().min(1).required(),
      then: Joi.required(),
      otherwise: Joi.optional().default('no-reply@localhost'),
    })
    .messages({ 'string.pattern.base': 'MAIL_FROM must contain an address' }),
  PASSWORD_RESET_TTL_MINUTES: Joi.number()
    .integer()
    .min(5)
    .max(1440)
    .default(30),
  EMAIL_VERIFICATION_TTL_HOURS: Joi.number()
    .integer()
    .min(1)
    .max(168)
    .default(48),
  INVITATION_TTL_DAYS: Joi.number().integer().min(1).max(30).default(7),
  /** Encrypts TOTP secrets at rest. Changing it invalidates every enrolled authenticator. */
  MFA_ENCRYPTION_KEY: Joi.string()
    .min(32)
    .invalid(...EXAMPLE_SECRET_PLACEHOLDERS)
    .required()
    .messages({
      'any.invalid': `MFA_ENCRYPTION_KEY is still the .env.example placeholder; ${GENERATE_HINT}`,
    }),
  REQUIRE_SUPER_ADMIN_MFA: Joi.boolean().default(true),
});

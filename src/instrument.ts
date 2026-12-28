import * as Sentry from '@sentry/nestjs';

// Must be imported before anything else in main.ts. Error tracking is enabled only
// when SENTRY_DSN is set; without it every Sentry call is a no-op.
if (process.env.SENTRY_DSN) {
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    environment: process.env.NODE_ENV ?? 'development',
    tracesSampleRate: Number(process.env.SENTRY_TRACES_SAMPLE_RATE ?? 0),
  });
}

# Deployment & operations

## Build artefact

For the customer-facing frontend, see [Customer billing console](customer-console.md). Its gateway and static build are separate from the backend image.

`Dockerfile` has three stages:
1. **deps:** `npm ci`.
2. **build:** `prisma generate`, `nest build`, then `npm prune --omit=dev`.
3. **runtime:** `node:22-bookworm-slim` running as the non-root `node` user, with `HEALTHCHECK` on `/health` and `CMD node dist/main.js`. The Prisma CLI is a production dependency so the same image can run migrations.

CI builds the image on every push. Pushing a `v*.*.*` tag publishes it to GHCR (`.github/workflows/release.yml`).

## Environment

All variables are documented in `.env.example` and validated at boot. The process exits with a list of every problem when something is missing or malformed. Required variables:
- `DATABASE_URL`
- `JWT_ACCESS_SECRET` (≥ 32 characters)
- `MFA_ENCRYPTION_KEY` (≥ 32 characters, different from the JWT secret; encrypts two-factor secrets)
- `STRIPE_SECRET_KEY` (`sk_`/`rk_` prefix)
- `STRIPE_WEBHOOK_SECRET` (`whsec_` prefix)
- `FRONTEND_URL`

Production checklist:

- [ ] `NODE_ENV=production` (JSON logs by default)
- [ ] Secrets come from the platform's secret store, never from a committed or archived `.env`
- [ ] `TRUST_PROXY=true` when running behind a load balancer or reverse proxy, so rate limits see client IPs
- [ ] `SWAGGER_ENABLED=false`, unless the docs should be public
- [ ] `SENTRY_DSN` set
- [ ] `SMTP_URL` + `MAIL_FROM` set (a verified sender at your provider), otherwise reset and verification emails are only logged
- [ ] `MFA_ENCRYPTION_KEY` stored in the secret store and backed up: losing or changing it disables every enrolled authenticator
- [ ] `REQUIRE_SUPER_ADMIN_MFA=true` (the default)
- [ ] Server clocks synced (NTP): TOTP codes and "sign out everywhere" depend on them
- [ ] PostgreSQL timezone is UTC; connection pool sized with `?connection_limit=` in `DATABASE_URL`
- [ ] Stripe webhook endpoint uses API version `2025-08-27.basil` and subscribes to the events in [webhooks.md](webhooks.md#events)
- [ ] SUPER_ADMIN created once with `node dist/scripts/seed.js`, then two-factor set up at first sign-in

## Release procedure

1. **Build:** the tagged image is built by CI and pushed to GHCR.
2. **Migrate:** run once per release, *before* rolling out the new containers:
   `docker run --rm --env-file prod.env ghcr.io/<owner>/<repo>:<version> npx prisma migrate deploy`
3. **Roll out:** start the new containers. The platform should wait for `/health` to return 200.
4. **Verify:** check `GET /health` and `GET /api/v1/admin/metrics` (`webhooks.failedLast24h`), and Sentry.

**Rollback:** redeploy the previous image tag. Migrations only move forward, so schema changes must be backward compatible with the previous release (expand → contract): add a column in release N, start using it in N+1, remove the old one in N+2. Never edit an applied migration.

## Graceful shutdown

`app.enableShutdownHooks()` handles SIGTERM. Nest stops accepting connections, finishes in-flight requests, waits for background email tasks (`BackgroundTasks`), and only then `PrismaService.onModuleDestroy` closes the database pool. Give the container at least 10 s to stop. A webhook interrupted mid-flight is safe either way: its transaction rolls back and Stripe redelivers it.

## Health and monitoring

| Signal | Where | Alert when |
|---|---|---|
| Liveness/readiness | `GET /health` (503 when the DB is unreachable) | non-200 for > 1 min |
| Errors | Sentry (`SENTRY_DSN`); JSON error logs carry `requestId` | new issue / error-rate spike |
| Webhook health | `GET /api/v1/admin/metrics` → `webhooks.failedLast24h`, `webhooks.stuckPending` | > 0 |
| Double billing | `GET /api/v1/admin/metrics` → `companiesWithDuplicateSubscriptions`; Sentry message "Duplicate live subscription detected" | not empty |
| Billing drift | `npm run reconcile` as a nightly job (exits 1 on errors) | non-zero exit / `missingInStripe` not empty |
| Email delivery | log `background task failed` (task `password-reset-email`, `email-verification`, `security-notice:*`), Sentry tag `backgroundTask` | any |
| Account attacks | audit actions `auth.mfa_locked`, `auth.refresh_token_reuse_detected`, spikes of `auth.password_reset_requested` | unusual volume |
| Access log | one JSON line per request: method, path, status, durationMs, requestId, userId, companyId | p95 latency / 5xx rate |

## Scheduled jobs

Only one is recommended: nightly reconciliation (`node dist/scripts/reconcile.js`). Run it from your platform's cron: a Kubernetes CronJob, ECS scheduled task, systemd timer or GitHub Actions `schedule`. Renewals, retries and dunning happen in Stripe, so no job queue is needed.

## Scaling out

The API is stateless (JWT, database-backed refresh tokens), so it scales horizontally behind a load balancer. The only per-instance state is the **rate-limit counter**. With more than one instance, move the throttler to shared storage, e.g. `@nestjs/throttler` with a Redis store. That is the first concrete reason to introduce Redis. A queue (e.g. BullMQ) becomes worth it only if webhook processing time approaches Stripe's delivery timeout; the pipeline already stores events first, so moving processing to a worker is a small change.

## Secrets rotation (do this now)

The original project archive contained a real-looking `.env`. Treat every value in it as compromised:

| Secret | Where to rotate |
|---|---|
| Database password | PostgreSQL (`ALTER ROLE ... PASSWORD`), then `DATABASE_URL` |
| JWT secret | Generate ≥ 32 random bytes → `JWT_ACCESS_SECRET` (the old `JWT_SECRET` is no longer read) |
| Gmail app password | Google Account → Security → App passwords → revoke (no longer used by this app) |
| Cloudinary API key/secret | Cloudinary console → regenerate (no longer used by this app) |
| Stripe secret key | Dashboard → Developers → API keys → roll key → `STRIPE_SECRET_KEY` |

`MFA_ENCRYPTION_KEY` is new in 1.1.0 (never in the old `.env`). Rotate it only if it leaks: every enrolled user must then set two-factor up again (`npm run mfa:reset -- <email>` per user).

# SaaS Billing System

Multi-tenant subscription billing API built with **NestJS 11** and **Prisma 6 / PostgreSQL**. Card payments are taken through a pluggable provider: **Stripe** (API version `2025-08-27.basil`, the original integration) or **Paymob** (what a merchant in Egypt can actually open an account with; see [docs/payments-paymob.md](docs/payments-paymob.md)). `PAYMENT_PROVIDER` selects one, and only that provider's keys are required.

Companies sign up, invite their team, buy a plan through Stripe Checkout, and manage their subscription, invoices and payment methods. Stripe is the source of truth for money; this service keeps a verified, idempotent projection of it and uses that projection to enforce plan entitlements such as seat limits and feature flags.

## Features

| Area | What you get |
|---|---|
| **Tenancy** | Company = tenant. Every tenant query is scoped by the caller's `companyId`; ids from other tenants behave like non-existent ones (404). |
| **Auth** | Register/login, 15-minute JWT access tokens, rotating single-use refresh tokens (stored hashed) with theft detection, change password, logout, and "sign out everywhere" that also ends access tokens. bcrypt hashing; passwords are never returned. |
| **Account security** | Forgot/reset password by single-use emailed link; email verification (on sign-up, invitation and email change); two-factor authentication with authenticator apps (TOTP) and recovery codes, required for SUPER_ADMIN; security notices by email (password, email and two-factor changes). |
| **Roles** | `USER` < `ADMIN` < `SUPER_ADMIN` (platform operator; only via seed). |
| **Team** | Invite by email link: the invitee chooses their own password; pending invitations hold seats; resend (with cool-down), revoke, expiry; a daily cap against spam. Direct add with a temporary password still works. |
| **Self-service account** | Edit your name, change your sign-in email (confirmed from the new inbox, old inbox notified), sign out every other device. |
| **Plans** | Catalogue mirrored to Stripe products/prices. Re-pricing creates a new price; existing subscribers keep theirs. Plans are archived, never deleted. |
| **Checkout & portal** | Stripe Checkout (subscription mode, trials, optional promo codes and Stripe Tax); Stripe customer portal. Redirect URLs are built on the server. |
| **Subscriptions** | Current subscription, history, cancel at period end or now, resume, upgrade/downgrade with proration. |
| **Invoices & payments** | Invoices with line items, and payments (success, failure, partial/full refund), written **only** from verified Stripe webhooks. |
| **Webhooks** | Signature-verified, stored first, applied at most once (unique event id), protected against out-of-order delivery, transactional, and retried by Stripe on failure. Failed events can be re-processed by a super admin. |
| **Entitlements** | `Plan.features` (e.g. `{ "maxUsers": 10, "auditLog": true }`) with seat limits enforced atomically and a `@RequireFeature()` guard. |
| **Audit trail** | Security and billing changes, with actor and request id. Company view (plan feature) and platform view. |
| **Platform admin** | Tenants, deactivate/reactivate, MRR per currency, webhook console with retry, audit log, Stripe reconciliation. |
| **Operations** | Env validation at boot, JSON logs with request ids, optional Sentry, `/health`, graceful shutdown, rate limiting, helmet, CORS allow-list, Swagger at `/docs`, Docker, CI/CD. Email over any SMTP provider (logged only when `SMTP_URL` is empty). |

## Customer console

The customer console and keyless local checkout simulator are documented in [Customer billing console](docs/customer-console.md). For the API by itself, follow the steps below.

## Quick start

### With Docker (Postgres + API)

```bash
cp .env.example .env            # add your Stripe test keys, a JWT secret and an MFA key
docker compose up --build       # Postgres, migrations, API on http://localhost:3000
docker compose --profile stripe up   # + Stripe CLI forwarding webhooks (prints the whsec_ secret)
docker compose --profile mail up     # + Mailpit: set SMTP_URL=smtp://mailpit:1025, read mail at http://localhost:8025
```

### Locally

Requirements: Node 22+, PostgreSQL 14+ (set the server timezone to UTC). Start from a **fresh** `.env` made from `.env.example`; never reuse the `.env` of version 0.0.1.

```bash
npm ci                          # also runs `prisma generate` (postinstall)
npx prisma generate             # only needed if the install skipped scripts or you changed schema.prisma
cp .env.example .env            # fill in DATABASE_URL, JWT_ACCESS_SECRET, MFA_ENCRYPTION_KEY, Stripe keys, FRONTEND_URL
npm run db:migrate              # prisma migrate deploy
npm run db:seed                 # creates the SUPER_ADMIN from SEED_SUPER_ADMIN_* vars
npm run start:dev
```

On Windows (PowerShell):

```powershell
npm ci
npx prisma generate
Copy-Item .env.example .env     # then edit .env
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"   # run twice: JWT_ACCESS_SECRET, MFA_ENCRYPTION_KEY
docker compose up -d db         # or use a local PostgreSQL and set DATABASE_URL
npm run db:migrate
npm run db:seed
npm run start:dev
```

To boot without a Stripe account yet, any `sk_test_…` / `whsec_…` values pass validation; only Stripe calls (checkout, portal, plan sync) will fail until real test keys are set.

Then:

- API: `http://localhost:3000/api/v1`
- Swagger UI: `http://localhost:3000/docs` (OpenAPI JSON at `/docs/openapi.json`)
- Health check: `http://localhost:3000/health`
- Local webhooks: `stripe listen --forward-to localhost:3000/api/v1/webhooks/stripe`

**First run:** log in as the super admin and set up two-factor authentication (`POST /api/v1/auth/mfa/setup`, then `/enable`); the admin API stays locked until you do. Then create plans with `POST /api/v1/plans`, which also creates them in Stripe, register a company with `POST /api/v1/auth/register` and start a checkout. Without `SMTP_URL`, verification and reset links are printed in the API log (development only).

## Scripts

| Command | Purpose |
|---|---|
| `npm run start:dev` / `start:prod` | Run in watch mode / run the compiled build (`node dist/main`) |
| `npm run build` | Compile to `dist/` |
| `npm run typecheck` / `lint` / `format:check` | Static checks (CI runs all three) |
| `npm test` | Unit tests (`src/**/*.spec.ts`) |
| `npm run test:e2e` | End-to-end tests against a real Postgres. The database name **must contain `test`**, because tables are truncated. |
| `npm run db:migrate` / `db:migrate:dev` | Apply migrations (deploy) / create new ones (development) |
| `npm run db:seed` | Create the platform company + SUPER_ADMIN (idempotent) |
| `npm run reconcile` | Re-sync every Stripe subscription (for a nightly job); exits 1 on errors |
| `npm run passwords:hash-legacy` | One-off remediation for plaintext passwords stored by the old API (see CHANGELOG) |
| `npm run mfa:reset -- <email>` | Operator break-glass: remove a user's two-factor and sign them out (verify their identity first) |
| `npm run perf:seed` / `perf:explain <companyId>` | Generate profiling data / print query plans (never in production) |

## Testing

```bash
docker compose up -d db                      # creates saas_billing and saas_test
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/saas_test npx prisma migrate deploy
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/saas_test npm run test:e2e
npm test
```

- **95 unit tests** cover mappers, validation, the error filter, pagination, env rules, MRR, TOTP/HOTP (RFC 4226/6238 test vectors), base32, encryption and email templates.
- **160 e2e tests** cover auth, tenant isolation, roles, seat limits under concurrency, plans, checkout (one payable session), subscription changes, invoices, entitlements, the webhook pipeline (signatures, duplicates, concurrency, ordering, same-second ties, retries, stale locks, refunds before payments), admin tools, rate limiting, password reset, email verification, two-factor (enrolment, replay, recovery codes, lockout, SUPER_ADMIN enforcement, admin reset), security notices, team invitations (seats, races, expiry, resend, revoke, tenant isolation) and self-service account changes.
- Only the Stripe network layer and email delivery are faked. Webhook signatures are verified by the real Stripe SDK.

## Stripe setup

1. Use test-mode keys while developing (`sk_test_...`).
2. Create a webhook endpoint pointing to `https://<api>/api/v1/webhooks/stripe`. Pin it to API version **2025-08-27.basil** and subscribe to the events listed in [docs/webhooks.md](docs/webhooks.md#events).
3. Put the endpoint's signing secret in `STRIPE_WEBHOOK_SECRET`.
4. Configure the customer portal in the Stripe dashboard (allowed plan changes, cancellation).

## Project structure

```
src/
  main.ts, app.module.ts, app.setup.ts     bootstrap + shared HTTP configuration
  config/        env validation              common/   guards, pipe, filter, pagination, request context,
                                                        background tasks, encryption, row locks
  prisma/        PrismaService               scripts/  seed, reconcile, legacy passwords, MFA reset, perf tools
  modules/
    auth (+ mfa)  mail  user  invitation  company  plan  subscription  billing  payment
    webhook  stripe  entitlements  audit  admin  health
prisma/          schema.prisma + migrations
test/            e2e suites + fake Stripe, fake mail, fixtures, factories
docs/            architecture, billing flows, webhooks, database, API, deployment, security, performance
```

## Documentation

- [Customer billing console](docs/customer-console.md)
- [Architecture](docs/architecture.md)
- [Billing flows](docs/billing-flows.md)
- [Webhooks](docs/webhooks.md)
- [Database & ER diagram](docs/database.md)
- [API reference](docs/api.md)
- [Deployment & operations](docs/deployment.md)
- [Security](docs/security.md)
- [Performance](docs/performance.md)
- [Troubleshooting](docs/troubleshooting.md)
- [Upgrade report](docs/UPGRADE_REPORT.md)
- [CHANGELOG](CHANGELOG.md): read this first when upgrading (from 0.0.1, or from 1.0.0 to 1.1.0). It includes breaking changes, environment variable changes and legacy data handling.

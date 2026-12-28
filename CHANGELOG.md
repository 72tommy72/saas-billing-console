# Changelog

## Unreleased

### Fixed
- The console gateway's route allowlist was missing `GET /billing/payment-provider`, so on a Paymob deployment the plans, subscription and payments screens fell back to "Stripe" and offered a billing-portal button Paymob does not have. The route now passes, and those screens show the configured provider, its mode and its own note.
- Checkout polling behind the gateway accepted only Stripe session ids (`cs_…`). Paymob redirects back with this API's own reference (`sbp1.…`), so the success screen's `GET /billing/checkout/:id` was refused before it reached the API. Both id shapes now pass.

## 1.2.3 — 2026-10-03

Gaps found by checking every designed screen (Google Stitch prompts) against the API.

### Added
- Audit logs (company and platform) filter by `actorType` and by date range (`from` inclusive, `to` exclusive), as the audit-log screens need.
- `GET /admin/metrics` returns `lastReconciliation` (time, manual or scheduled, summary) for the admin overview and the reconciliation page.

## 1.2.2 — 2026-09-26

### Fixed
- The app refused to start from a `.env` copied from `.env.example`: `DEFAULT_MAX_USERS=` (empty) failed validation ("must be a number"). An empty value now means "not set" (unlimited).
- A new test validates `.env.example` itself, so the example can't drift from the rules again.

### Changed
- `JWT_ACCESS_SECRET` and `MFA_ENCRYPTION_KEY` reject the `.env.example` placeholder values, with a message showing how to generate real ones.

## 1.2.1 — 2026-09-26

### Fixed
- A fresh install could fail to compile with "`@prisma/client` has no exported member `Role`" (113 errors) because the Prisma client was never generated: `npm install` only ran Prisma's own best-effort postinstall, and the local setup steps didn't mention `prisma generate`. The project now runs `prisma generate` in its own `postinstall`, CI generates explicitly before type-checking, and the README has Windows (PowerShell) setup steps.

## 1.2.0 — 2026-09-25

Team invitations and self-service account settings. Additive for API clients; run `npm run db:migrate` (migration `20260925160000_team_invitations`).

### Added
- **Team invitations:** `POST /invitations` (ADMIN) emails a link to `FRONTEND_URL/accept-invitation?token=…`; the invitee opens it (`POST /invitations/preview`) and chooses a name and password (`POST /invitations/accept`), which signs them in with a verified email. List (`GET /invitations`), resend (new link, 1-minute cool-down) and revoke (`DELETE /invitations/:id`). Pending invitations hold seats (`maxUsers`); at most 100 invitation emails per company per day; invitations for an address that gets an account elsewhere are retired. New variable `INVITATION_TTL_DAYS` (default 7).
- **Self-service account:** `PATCH /auth/me` (name); `POST /auth/change-email` + `POST /auth/confirm-email-change` (password required, confirmed from the new inbox, old inbox notified); `POST /auth/logout-others` (needs this device's refresh token).
- `GET /entitlements` → `usage.pendingInvitations`; `PLAN_LIMIT_REACHED` details include `pendingInvitations`.

### Changed
- Direct adds (`POST /users`) also count pending invitations against the seat limit (adding someone who has a pending invitation reuses that seat).
- Any "sign out everywhere" (password change/reset, admin-set password, two-factor enable/reset, token theft, sign out other devices) also cancels a pending email change.
- Row locks for seats and credentials now use `FOR NO KEY UPDATE`, so audit inserts are never blocked by them.

### Tests
- 251 automated tests (92 unit, 159 e2e), with new `invitations` and `account` e2e suites.

## 1.1.0 — 2026-09-25

Account security: password reset, email verification, two-factor authentication and security notices. Additive and backward compatible for API clients, with two operational changes (below).

### ⚠️ Action required when upgrading from 1.0.0

1. **New required variable `MFA_ENCRYPTION_KEY`** (≥ 32 random characters, different from `JWT_ACCESS_SECRET`). The API refuses to start without it. Store and back it up like the JWT secret.
2. **SUPER_ADMIN must set up two-factor.** After upgrading, a SUPER_ADMIN without it gets `403 MFA_ENROLLMENT_REQUIRED` from the admin API until they call `POST /api/v1/auth/mfa/setup` and `POST /api/v1/auth/mfa/enable`. Set `REQUIRE_SUPER_ADMIN_MFA=false` only as a temporary escape hatch.
3. Set `SMTP_URL` and `MAIL_FROM` so reset and verification emails are delivered (optional in development: without them emails are logged).
4. Run `npm run db:migrate` (migration `20260925090000_account_security`, additive only).

### Added
- `POST /auth/forgot-password` and `POST /auth/reset-password`: single-use emailed links (30 min), same answer whether or not the account exists, one email per minute per account. Also the self-service way back in for legacy accounts invalidated by `passwords:hash-legacy`.
- `POST /auth/verify-email`, `POST /auth/resend-verification`: verification links on sign-up, invitation (`POST /users`) and every email change. `GET /auth/me` returns `emailVerified`, `emailVerifiedAt`, `mfaEnabled`; user lists return `emailVerifiedAt`, `mfaEnabledAt`.
- Two-factor authentication (authenticator apps, TOTP): `POST /auth/mfa/setup|enable|disable|recovery-codes`, two-step sign-in (`POST /auth/login` → `{ mfaRequired, mfaToken }` → `POST /auth/login/mfa`), 10 single-use recovery codes, replay protection, lockout after 5 wrong codes on any code-checking route.
- `DELETE /users/:id/mfa`: an ADMIN who uses two-factor can reset a member's (lost phone). `npm run mfa:reset -- <email>` for operators.
- Security notice emails for password changes/resets, admin-set passwords, email changes (to the old address) and two-factor changes.
- "Sign out everywhere" now also rejects existing access tokens (`User.sessionsValidFrom`), not only refresh tokens.
- `MailModule` (any SMTP provider via `SMTP_URL`; Mailpit in `docker compose --profile mail`), `BackgroundTasks` drained on shutdown.
- New variables: `MFA_ENCRYPTION_KEY`, `REQUIRE_SUPER_ADMIN_MFA`, `SMTP_URL`, `MAIL_FROM`, `APP_NAME`, `PASSWORD_RESET_TTL_MINUTES`, `EMAIL_VERIFICATION_TTL_HOURS`.

### Changed
- `POST /auth/login` returns a challenge instead of tokens for accounts with two-factor. Clients must handle `mfaRequired` (accounts without two-factor are unchanged).
- Refresh-token rotation and every session revocation lock the user row (closes a race where a rotation in flight could survive "sign out everywhere").
- Failed-login logs mask the email address.
- `nodemailer` 10 added; `npm audit` still reports 0 vulnerabilities.

### Tests
- 231 automated tests (90 unit, 141 e2e), including RFC 4226/6238 vectors and a new `account-security` e2e suite (password reset, verification, two-factor, SUPER_ADMIN enforcement, notices).

## 1.0.0 — 2026-09-24

The first working release. Version 0.0.1 could not build or boot:
- `import Joi from 'joi'` crashed at module load;
- the auth guard didn't compile;
- `start:prod` pointed to a file that was never emitted.

Almost every endpoint was an unauthenticated placeholder.

### ⚠️ Breaking changes

**API paths:** all endpoints moved under `/api/v1`, and resource names are now plural.

| 0.0.1 | 1.0.0 |
|---|---|
| `/user…` | `/api/v1/users…` (ADMIN) |
| `/company` (POST) | removed. Companies are created by `POST /api/v1/auth/register` |
| `/company` (GET/PATCH) | `/api/v1/company` |
| `/tenant…` | removed (Company is the tenant) |
| `/plan…` | `/api/v1/plans…` (writes: SUPER_ADMIN) |
| `/subscription` (POST) | removed. Subscriptions are created by Stripe Checkout + webhooks |
| `/subscription` (GET) | `/api/v1/subscriptions/current` and `/api/v1/subscriptions` |
| `/subscription/:id` (DELETE) | `POST /api/v1/subscriptions/current/cancel` |
| `/billing/checkout` | `/api/v1/billing/checkout`, body `{ planId }` only; redirect URLs are built on the server |
| `/billing/invoices`, `/billing/history` | `/api/v1/billing/invoices`, `/api/v1/subscriptions` |
| `/payments` (POST) | **removed** (security: anyone could create "succeeded" payments) |
| `/payments` (GET) | `/api/v1/payments` (ADMIN, own company only) |
| `/webhook` | `/api/v1/webhooks/stripe` — update the Stripe endpoint URL |
| `/` | unchanged ("Hello World!") |

Other API changes:
- **Auth:** every route requires `Authorization: Bearer <jwt>` (standard scheme; the custom `BEARER_TOKEN` prefix is gone), except register, login, refresh, public plans, the webhook and health.
- **Roles:** `role` accepts `ADMIN`/`USER` (legacy `admin`/`member` still map to them). Responses use the enum values.
- **Money:** plan and payment amounts are **integers in minor units** (`unitAmount: 1999`), not floats.
- **Errors:** one envelope with a `code` field; see [docs/api.md](docs/api.md).

**Environment variables:**

| Removed | Replacement |
|---|---|
| `JWT_SECRET` | `JWT_ACCESS_SECRET` (≥ 32 characters, validated) |
| `STRIPE_KEY` | `STRIPE_SECRET_KEY` (`sk_test_`/`sk_live_` prefix) |
| `BEARER_TOKEN` | — (standard `Bearer` scheme) |
| `SALT_ROUNDS` | `BCRYPT_ROUNDS` (10–15, default 12) |
| `ENVIROMENT` (typo), `DEV_URL`, `PRODUCTION_URL` | `NODE_ENV`, `FRONTEND_URL` |
| `EMAIL`, `PASS`, `CLOUD_NAME`, `API_KEY`, `API_SECRET`, `FOLDER_CLOUD_NAME` | — (were never used; **revoke these credentials**) |
| — | new: `STRIPE_WEBHOOK_SECRET`, `FRONTEND_URL`, `CORS_ORIGINS`, `TRUST_PROXY`, throttling, logging, `SENTRY_DSN`, … (see `.env.example`) |

### Upgrading an existing database

1. **Back up the database.**
2. Run `npm run db:migrate`. The two new migrations convert data in place and never drop rows. Details are in [docs/database.md](docs/database.md#migrations).
3. Run `npm run passwords:hash-legacy -- --dry-run`, then `npm run passwords:hash-legacy`. Passwords stored by 0.0.1 were plaintext and were publicly readable through `GET /user`, so by default they are **invalidated**; admins set new ones. Use `--keep` only if you accept that risk.
4. Review legacy payments with `SELECT * FROM "Payment" WHERE "lastEventAt" IS NULL;`. They came from the removed unauthenticated endpoint and were never verified by Stripe.
5. Run `npm run db:seed` to create the SUPER_ADMIN, then re-create plans through `POST /api/v1/plans` (or attach Stripe product/price ids to the existing plans).
6. Point the Stripe webhook endpoint at `/api/v1/webhooks/stripe` and set its API version to `2025-08-27.basil`.

### Added

Authentication with refresh-token rotation, RBAC, tenant isolation, Stripe Checkout, the customer portal, subscription management (cancel, resume, change plan), invoices with line items, webhook-driven payments and refunds, an idempotent and ordered webhook pipeline with an admin retry, entitlements with seat limits, an audit log, platform admin (metrics/MRR, tenants, reconciliation), env validation, structured logging with request ids, Sentry, health checks, graceful shutdown, rate limiting, helmet, CORS, Swagger, Docker, CI/CD, and 169 automated tests (57 unit, 112 e2e against PostgreSQL).

### Removed

Placeholder modules and the Tenant module, the broken guard, dead Mongoose code, and 13 unused dependencies (`passport*`, `jsonwebtoken`, `cors`, `multer`, `dotenv`, `swagger-ui-express`, `@swc/*`, `@types/stripe`, …). `npm audit` went from 50 advisories to 0.

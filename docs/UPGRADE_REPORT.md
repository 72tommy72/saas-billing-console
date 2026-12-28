# Upgrade report

Every item of the audit checklist, with its status and where to verify it. Version 1.1.0 adds Phase 12 (account security), which closes the items that 1.0.0 listed as "not done on purpose" wherever the reason has gone away. Version 1.2.0 adds Phase 13 (team invitations and self-service account).

**Legend:** ✅ done and verified · 🟡 done, needs a step only you can take · ➖ intentionally not done (reason given)

## How it was verified

- `tsc --noEmit`: 0 errors
- ESLint (type-aware): 0 errors, 0 warnings
- Prettier: clean
- **92 unit tests** (including the RFC 4226 / RFC 6238 test vectors)
- **159 e2e tests** against real PostgreSQL 16 with the server timezone set to `Africa/Cairo` (repeated runs, no flakes)
- mutation checks on the new security code: disabling replay protection, the SUPER_ADMIN two-factor rule, the "link bound to its address" rule, seat reservation by pending invitations or the single-use invitation claim each makes the suite fail
- real SMTP delivery through nodemailer to a local SMTP server (verification + reset emails received), production boot without SMTP (warning, no tokens in logs), graceful shutdown
- migrations applied to a database seeded with messy legacy data
- a structural drift check (Prisma model vs. database: 12 models, 9 enums, 32 indexes, 15 FKs; no drift)
- `EXPLAIN ANALYZE` on 30k-row tables
- production build booted, and every route mapped
- `npm audit`: 0 vulnerabilities

**Limitations of the build environment:**
- Prisma's native engine download and the Docker daemon were unavailable there. Tests ran on Prisma's WASM query compiler with the `pg` driver adapter, a test-only setting that is not part of the delivered code.
- The Docker image build and Prisma's official `migrate diff` drift check therefore run for the first time in GitHub Actions (`.github/workflows/ci.yml`).

## Phase 0 — Baseline

| Item | Status | Evidence |
|---|---|---|
| B1 Joi import crash | ✅ | `import * as Joi` everywhere; app boots |
| B2 Broken AuthGuard | ✅ | Replaced by `common/guards/jwt-auth.guard.ts` + `roles.guard.ts` |
| B3 Wrong production entry path | ✅ | Prisma module moved to `src/prisma`; `dist/main.js` built, `start:prod` works |
| B4 CI | ✅ | `.github/workflows/ci.yml` (quality, e2e with Postgres + drift check, Docker build) |
| B5 Smoke e2e | ✅ | `test/app.e2e-spec.ts` (`GET /` still "Hello World!") |
| 4th blocker found while building | ✅ | `updateUser` passed `role: 'admin'` to the Prisma enum (a type error plus a runtime 500); fixed through the explicit role mapping (S5) |

## Phase 1 — Critical security & correctness

| Item | Status | Evidence |
|---|---|---|
| S1 Rotate leaked secrets, `.env.example` | 🟡 | `.env.example` added; `.env` excluded from the delivered archive. **You must rotate the old credentials** ([deployment.md](deployment.md#secrets-rotation-do-this-now)) |
| S2 Env validation | ✅ | `config/env.validation.ts` + `env.validation.spec.ts` |
| S3 Auth module | ✅ | register/login/refresh/logout/me/change-password; `auth.e2e-spec.ts` |
| S4 Password hashing, never returned | ✅ | bcrypt + global `omit`; `users.e2e-spec.ts`; `passwords:hash-legacy` script |
| S5 Role rules | ✅ | `user.schemas.ts` mapping; SUPER_ADMIN only via seed; `users.e2e-spec.ts` |
| S6 Tenant scoping | ✅ | `tenant-isolation.e2e-spec.ts` |
| S7 Lock down `POST /payments` | ✅ | Removed; `app.e2e-spec.ts` asserts 404 |
| S8 Webhook raw body + secret + service | ✅ | `rawBody: true`, `WebhookService`; `webhooks.e2e-spec.ts` |
| S9 WebhookEvent persistence + dedup | ✅ | Unique `stripeEventId`, re-claim FAILED or stale; concurrency test |
| S10 Throttling, helmet, CORS | ✅ | `throttling.e2e-spec.ts`, `app.e2e-spec.ts` |

## Phase 2 — Code quality

| Item | Status | Evidence |
|---|---|---|
| Q1 Pipe returns the validated value; no echoed values | ✅ | `joi-validation.pipe.spec.ts` |
| Q2 Exception filter (P2002/P2025/P2003) | ✅ | `all-exceptions.filter.spec.ts` |
| Q3 Dead code, unused deps, patch updates | ✅ | 13 packages removed; Nest 11.2.6, Stripe 18.5; audit 50 → 0 |
| Q4 ESLint/Prettier; no `--fix` in `lint` | ✅ | `eslint.config.mjs` (type-aware); `lint` / `lint:fix` split |
| Q5 One contract source; shared schemas | ✅ | `*.schemas.ts` (Joi + type) also drive Swagger; `common/validation.ts` |

## Phase 3 — Architecture

| Item | Status | Evidence |
|---|---|---|
| A1 Tenant vs Company | ✅ | Company kept (DB-backed); Tenant module removed |
| A2 StripeService, WebhookService, `@CurrentUser()` | ✅ | `modules/stripe`, `modules/webhook`, `common/decorators` |

## Phase 4 — Testing

| Item | Status | Evidence |
|---|---|---|
| T1 Test infrastructure | ✅ | `test/utils/*` (app factory, DB reset with a safety guard, factories, Stripe fixtures, fake Stripe with real signature verification) |
| T2 Priority suite | ✅ | 13 e2e suites / 159 tests; 11 unit suites / 92 tests |

## Phase 5 — Database

| Item | Status | Evidence |
|---|---|---|
| D1 Integer money | ✅ | Migration converts with `ROUND(x*100)`; tested on legacy rows |
| D2 Status enums | ✅ | 5 enums mirroring Stripe |
| D3 Unique Stripe ids, `Company.stripeCustomerId`, FK indexes | ✅ | Drift check: 27 indexes, 12 FKs |
| D4 Financial retention, soft delete | ✅ | RESTRICT on billing FKs; `Company.deletedAt`; admin deactivate/reactivate |
| D5 Cursor pagination | ✅ | `common/pagination.ts` (limit ≤ 100) |

## Phase 6 — Performance

| Item | Status | Evidence |
|---|---|---|
| P1 Seed + EXPLAIN | ✅ | [performance.md](performance.md): tenant list queries 8–9 ms → 0.05–0.12 ms; the user index was changed to `(companyId, createdAt)` because of the measurement |

## Phase 7 — Background processing

| Item | Status | Evidence |
|---|---|---|
| Queue (BullMQ/RabbitMQ) | ➖ | Not justified: webhook work is small and transactional; Stripe handles renewals and dunning |
| Reconciliation job (F8) | ✅ | `POST /admin/reconciliation/run` + `npm run reconcile` for cron |

## Phase 8 — Observability

| Item | Status | Evidence |
|---|---|---|
| O1 Structured logs, request id, PII redaction | ✅ | JSON logger, `x-request-id`, access log; webhooks log only id/type |
| O2 Error tracking + webhook failure signal | 🟡 | Sentry wired in (`SENTRY_DSN`); `failedLast24h`, `stuckPending` and `companiesWithDuplicateSubscriptions` metrics. **You provide the DSN and the alert rule** |

## Phase 9 — DevOps

| Item | Status | Evidence |
|---|---|---|
| V1 Dockerfile + compose | ✅ (built in CI) | Multi-stage, non-root, HEALTHCHECK; compose with db, migrate, api, stripe-cli |
| V2 `/health` + graceful shutdown | ✅ | `app.e2e-spec.ts`; `enableShutdownHooks` + Prisma disconnect |
| V3 CD with a migrate step + rollback | 🟡 | `release.yml` publishes to GHCR; runbook in [deployment.md](deployment.md). **The deploy target is yours to choose** |

## Phase 10 — Business features

| Item | Status | Evidence |
|---|---|---|
| F1 Plan catalogue ↔ Stripe | ✅ | `plans.e2e-spec.ts` |
| F2 Stripe Checkout | ✅ | `billing.e2e-spec.ts` |
| F3 Subscription sync + state machine | ✅ | `webhooks.e2e-spec.ts` |
| F4 Invoices + line items | ✅ | `webhooks.e2e-spec.ts`, `billing.e2e-spec.ts` |
| F5 Billing portal (+ direct cancel/resume/change plan) | ✅ | `billing.e2e-spec.ts` |
| F6 Entitlements (`maxUsers`, `@RequireFeature`) | ✅ | Concurrency-safe seat limit test |
| F7 Audit trail | ✅ | `admin.e2e-spec.ts` |
| F8 Reconciliation | ✅ | `admin.e2e-spec.ts` (idempotent, reports unmappable and missing) |
| Admin metrics (MRR) | ✅ | `admin.e2e-spec.ts` (per-currency, interval-normalised) |

## Phase 11 — Documentation

| Item | Status | Evidence |
|---|---|---|
| Doc1 README, env, troubleshooting | ✅ | `README.md`, `.env.example`, `docs/troubleshooting.md` |
| Doc2 Swagger | ✅ | `/docs`, bodies generated from Joi |
| Doc3 Billing and webhook flows, ER diagram | ✅ | `docs/billing-flows.md`, `docs/webhooks.md`, `docs/database.md` |

## Phase 12 — Account security (1.1.0)

| Item | Status | Evidence |
|---|---|---|
| Password reset by email | ✅ | `password-reset.service.ts`; `account-security.e2e-spec.ts` (8 tests, incl. legacy-password recovery) |
| Email verification | ✅ | `email-verification.service.ts`; 3 e2e tests (sign-up, resend, invite + email change) |
| Two-factor (TOTP + recovery codes), required for SUPER_ADMIN | ✅ | `mfa/`, `jwt-auth.guard.ts`; `totp.spec.ts`; 14 e2e tests + `super-admin-mfa-optional.e2e-spec.ts` |
| Security notices by email | ✅ | `security-notifier.service.ts`; 3 e2e tests |
| Sign out everywhere ends access tokens too | ✅ | `User.sessionsValidFrom`; e2e "signing out everywhere also ends access tokens" |
| Email provider | 🟡 | Any SMTP via `SMTP_URL`. **You choose the provider and verify the sender domain** |

A second independent review of Phase 12 found 1 high, 1 medium and 6 low issues before release; all were fixed and re-verified by the same reviewer:

| # | Severity | Defect | Fix |
|---|---|---|---|
| P1 | High | Enabling two-factor needed no password, so a stolen access token could enrol the thief's authenticator and lock the owner out | `enable` requires the password; the owner is emailed |
| P2 | Medium | The 5-attempt lockout only covered sign-in, not disabling two-factor or regenerating recovery codes | One shared check (`MfaService.attempt`) used by all three, counters committed |
| P3 | Low | Setup could overwrite the secret of a just-enabled factor (race) | Conditional update, `409` if already on |
| P4 | Low | Access tokens issued before enabling two-factor (or before any sign-out-everywhere) stayed valid for up to 15 min | `User.sessionsValidFrom`, checked by the guard |
| P5 | Low | A refresh rotation in flight could survive a concurrent "sign out everywhere" | Both lock the user row; theft handling runs in one transaction |
| P6 | Low | Concurrent forgot-password requests could pass the cool-down together; a queued email could use a stale address | Cool-down, issue and address re-read under the user row lock |
| P7 | Low | Recovery codes stored as unsalted SHA-256 | HMAC with a key derived from `MFA_ENCRYPTION_KEY` |
| P8 | Low | Email changes didn't notify the old address or void older links; an admin without two-factor could strip a colleague's | Old address notified, all emailed links voided (also on admin-set passwords); resetting someone's two-factor requires your own |

Accepted and documented limits are listed in [security.md](security.md#known-limits-accepted-documented).

## Phase 13 — Team invitations and self-service account (1.2.0)

| Item | Status | Evidence |
|---|---|---|
| Invite by email link; invitee sets own password | ✅ | `modules/invitation`; `invitations.e2e-spec.ts` (12 tests: flow, duplicates, seats, concurrency, resend/revoke, expiry, plan shrink, single use under concurrency, retired invitations, daily cap, tenant isolation) |
| Pending invitations hold seats | ✅ | `EntitlementsService.assertSeatAvailable` (`reserve` / `occupy`) |
| Edit own name, change own email, sign out other devices | ✅ | `email-change.service.ts`, `TokenService.revokeOthers`; `account.e2e-spec.ts` (6 tests) |

A third independent review (of Phase 13) found 1 high, 1 medium and 4 low issues, plus one low issue in its re-check; all were fixed and re-verified:

| # | Severity | Defect | Fix |
|---|---|---|---|
| I1 | High | A pending email change survived a password reset: someone who knew the password could still move the account to their inbox after the owner secured it | Every sign-out-everywhere deletes pending email changes; confirm also rejects requests older than the last one |
| I2 | Medium | "Sign out other devices" turned a stolen 15-minute access token into a long-lived session and locked the owner out | Requires this device's refresh token |
| I3 | Low | An old invitation link could still be accepted if it raced a resend | The accept claim is bound to the token hash |
| I4 | Low | `FOR UPDATE` on Company/User blocked audit inserts and could deadlock two flows | `FOR NO KEY UPDATE` |
| I5 | Low | Invitations for an address that registered elsewhere kept holding seats | Retired automatically (sign-up, direct add, email changes, acceptance) |
| I6 | Low | No resend cool-down or daily cap (email spam) | 1 minute per invitation, 100 emails per company per day |
| I7 | Low | Directly adding an invited person could be refused for lack of the seat their own invitation held | Their invitation is retired before the seat check |

## Independent review

After the roadmap was implemented, a separate reviewer that had not written the code audited the billing, webhook and auth paths. It found six real defects. All six are fixed, and each has a regression test that failed before the fix.

| # | Severity | Defect | Fix | Regression test |
|---|---|---|---|---|
| R1 | High | Stale events could overwrite newer state: a plain read of `lastEventAt` let parallel deliveries interleave, and same-second events (`invoice.paid` + `invoice.finalized`, `subscription.created` + `.updated`) could move a paying customer backwards | Subscription events apply the object fetched from Stripe at processing time; invoices have a lifecycle guard (`isInvoiceRegression`); payments are monotonic; every sync takes `SELECT … FOR UPDATE` | `webhooks.e2e-spec.ts`: "applies Stripe’s current state regardless of delivery order", "same-second events … cannot regress a paying customer", "concurrent different events for one subscription converge…", "never moves an invoice backwards…" |
| R2 | Medium-high | A redelivery of an event held by a crashed worker got `200 {duplicate}`, so Stripe stopped retrying and the event stayed PENDING forever | A held event answers `409 WEBHOOK_EVENT_IN_PROGRESS`; admins can retry stale PENDING events; `webhooks.stuckPending` metric | "never acknowledges an event another worker holds…", "SUPER_ADMIN can recover an event stuck in PENDING (dead worker)" |
| R3 | Medium | Two open Checkout sessions (two tabs or two admins) could create two paid subscriptions, both with a trial | Per-company advisory lock around Checkout; older open sessions are expired first; a second live subscription is flagged (audit entry, Sentry, `companiesWithDuplicateSubscriptions`) | `billing.e2e-spec.ts`: "keeps at most one payable checkout session per company, even under concurrency"; `webhooks.e2e-spec.ts`: "flags a company that ends up with two live subscriptions" |
| R4 | Medium-low | A refund that arrived before its payment row was marked IGNORED and lost | For a known customer the event fails (500), so Stripe redelivers it once the payment exists | "a refund that arrives before its payment is retried, not lost" |
| R5 | Low-medium | Tokens revoked by a password change or company deactivation were treated as theft, killing the user's new sessions | Only a *rotated* token (`replacedById`) counts as reuse, outside a 10 s grace window; bulk sign-outs are not a theft signal | `auth.e2e-spec.ts`: "tokens revoked by a password change are dead, not a theft signal" |
| R6 | Low | Tenant audit logs showed the platform operator's name and email on entries written by reconciliation or deactivation | Actors from another company are shown as "Platform operator" with no id or email | `admin.e2e-spec.ts`: "does not reveal the platform operator's identity in a tenant's audit log" |

The reviewer also confirmed as correct: tenant scoping on every read and write, the role hierarchy and SUPER_ADMIN protection, the seat-limit lock, single-winner refresh rotation, idempotent Stripe customer creation, the basil field mapping against SDK 18.5, the app setup (raw body, guard order, CORS, HS256), and that both hand-written migrations match `schema.prisma`.

## Not done on purpose

Each of these has a concrete trigger for when it becomes worth adding:
- **Redis:** needed once there is more than one API instance, for shared rate limits.
- **A durable job queue:** once email volume or delivery guarantees require retries beyond "resend".
- **Custom proration or dunning:** Stripe already provides both.

Done in 1.1.0 (previously listed here): password reset, email verification, MFA for platform admins.

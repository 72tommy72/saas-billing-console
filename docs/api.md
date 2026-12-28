# API reference

- **Base URL:** `/api/v1` (URI versioning). Swagger UI is at `/docs`, and the OpenAPI JSON at `/docs/openapi.json`. Request bodies in Swagger are generated from the same Joi schemas that validate them.
- **Auth:** `Authorization: Bearer <accessToken>` on every route except those marked *public*.
- **Money:** integers in the minor unit plus a lowercase currency.
- **Dates:** ISO-8601 UTC.

## Conventions

**Errors** (every status):

```json
{
  "statusCode": 409,
  "error": "Conflict",
  "message": "The company already has a subscription; change plan instead",
  "code": "SUBSCRIPTION_ALREADY_ACTIVE",
  "details": { "subscriptionId": "…", "status": "ACTIVE" },
  "requestId": "3f0c…",
  "path": "/api/v1/billing/checkout",
  "timestamp": "2026-09-24T18:00:00.000Z"
}
```

- **Validation errors** are `400` with `code: VALIDATION_ERROR` and `details: [{ path, message }]`. Submitted values are never echoed back, and unknown fields are rejected.
- **Pagination:** list endpoints take `?limit=1..100` (default 20) and `&cursor=<id of the last item>`, and return `{ data: [...], nextCursor: string | null }`, newest first.
- **Request ids:** send `X-Request-Id` (8–128 characters from `[A-Za-z0-9_-]`) to correlate a request. The response always carries one back.
- **Rate limits:** `THROTTLE_LIMIT` per IP per `THROTTLE_TTL_MS` window; credential endpoints (sign-in, password reset, verification, two-factor) use `AUTH_THROTTLE_LIMIT`. Exceeding either returns `429`.
- **Wrong confirmation on a signed-in route** (current password, two-factor code) returns `400`, not `401`, so a client never mistakes it for an expired session. `401` always means "sign in again".

## Endpoints

| Method & path | Access | Purpose |
|---|---|---|
| `POST /auth/register` | public | Create a company + its first ADMIN; returns tokens |
| `POST /auth/login` | public | Email + password → `{ accessToken, refreshToken, expiresIn, user }`, or `{ mfaRequired: true, mfaToken, expiresIn: 300 }` when the account has two-factor |
| `POST /auth/login/mfa` | public | `{ mfaToken, code }` (6-digit app code or a recovery code) → token pair. Five wrong codes lock the second step for 15 min (`429`) |
| `POST /auth/refresh` | public | Single-use refresh-token rotation |
| `POST /auth/logout` | user | Invalidate a refresh token |
| `GET /auth/me` | user | Current user + company, with `emailVerified`, `emailVerifiedAt`, `mfaEnabled` |
| `PATCH /auth/me` | user | `{ name }` → updated profile |
| `POST /auth/change-email` | user | `{ newEmail, password }` → `202`; a confirmation link goes to the new address, the current one is notified. `400 SAME_EMAIL`, `409 EMAIL_ALREADY_REGISTERED` |
| `POST /auth/confirm-email-change` | public | `{ token }` from `FRONTEND_URL/confirm-email-change?token=…` → `{ email }`; the old address is notified. Cancelled by any password change/reset or sign-out-everywhere |
| `POST /auth/logout-others` | user | `{ refreshToken }` of this device → new token pair; every other session (refresh **and** access tokens) ends |
| `POST /auth/change-password` | user | Requires the current password; signs out everywhere (refresh **and** access tokens) and emails a notice |
| `POST /auth/forgot-password` | public | `{ email }` → always `202` with the same body; emails a single-use link to `FRONTEND_URL/reset-password?token=…` if the account exists (max one per minute) |
| `POST /auth/reset-password` | public | `{ token, newPassword }` → `204`; signs out everywhere, marks the email verified, keeps two-factor on |
| `POST /auth/verify-email` | public | `{ token }` from `FRONTEND_URL/verify-email?token=…` → `{ emailVerified: true }` |
| `POST /auth/resend-verification` | user | `202`, or `409 EMAIL_ALREADY_VERIFIED` |
| `POST /auth/mfa/setup` | user | → `{ secret, otpauthUrl }` (render `otpauthUrl` as a QR code). Not active until enabled |
| `POST /auth/mfa/enable` | user | `{ password, code }` → `{ recoveryCodes[10], ...new token pair }` (codes shown once); other sessions are signed out |
| `POST /auth/mfa/disable` | user | `{ password, code }` (app or recovery code) → `204`. `403 MFA_REQUIRED_FOR_ROLE` for SUPER_ADMIN |
| `POST /auth/mfa/recovery-codes` | user | `{ code }` (app code only) → `{ recoveryCodes }`; old codes stop working |
| `GET /company` | user | Own company (`hasBillingAccount`) |
| `PATCH /company` | ADMIN | Update profile (synced to the Stripe customer) |
| `GET /users` · `GET /users/:id` | ADMIN | Company users (with `emailVerifiedAt`, `mfaEnabledAt`) |
| `POST /users` | ADMIN | Add a user with a temporary password (`role`: `ADMIN`/`USER`, legacy `admin`/`member`); counts against `maxUsers`; emails them a verification link. Prefer invitations |
| `POST /invitations` | ADMIN | `{ email, role?, name? }` → `201` invitation (status `PENDING`). Emails a link to `FRONTEND_URL/accept-invitation?token=…` (valid `INVITATION_TTL_DAYS`). Holds a seat. `409 INVITATION_ALREADY_PENDING` / `EMAIL_ALREADY_REGISTERED`, `403 PLAN_LIMIT_REACHED`, `429 INVITATION_DAILY_LIMIT` (100 emails/day) |
| `GET /invitations` | ADMIN | `?status=pending|expired|accepted|revoked`, paginated; each item has `status` (`PENDING`, `EXPIRED`, `ACCEPTED`, `REVOKED`) and `invitedBy` |
| `POST /invitations/:id/resend` | ADMIN | New link + fresh expiry; the old link stops working. `429 INVITATION_RESEND_TOO_SOON` within a minute of the last send |
| `DELETE /invitations/:id` | ADMIN | Revoke a pending invitation (`204`) |
| `POST /invitations/preview` | public | `{ token }` → `{ email, name, role, companyName, invitedByName, expiresAt }` for the accept page; `400 INVALID_OR_EXPIRED_INVITATION` otherwise |
| `POST /invitations/accept` | public | `{ token, name, password }` → `201` signed-in token pair; the email counts as verified |
| `PATCH /users/:id` | ADMIN | Name, email (must be verified again; the old address is notified), password (signs them out; they are notified), role (not your own) |
| `DELETE /users/:id` | ADMIN | Remove a user (not yourself) |
| `DELETE /users/:id/mfa` | ADMIN with two-factor | Reset a member's two-factor (lost phone) and sign them out; the member is emailed |
| `GET /plans` · `GET /plans/:id` | public | Active plans; SUPER_ADMIN may pass `includeInactive=true` |
| `POST /plans` | SUPER_ADMIN | Create a plan + Stripe product/price |
| `PATCH /plans/:id` | SUPER_ADMIN | Update; a price change creates a new Stripe price |
| `DELETE /plans/:id` | SUPER_ADMIN | Archive (never hard-deletes) |
| `GET /subscriptions/current` | user | Live subscription (404 `NO_ACTIVE_SUBSCRIPTION`) |
| `GET /subscriptions` | ADMIN | History |
| `POST /subscriptions/current/cancel` | ADMIN | `{ atPeriodEnd?: boolean }` (default true) |
| `POST /subscriptions/current/resume` | ADMIN | Undo a scheduled cancellation |
| `POST /subscriptions/current/change-plan` | ADMIN | `{ planId }`, prorated |
| `POST /billing/checkout` | ADMIN | `{ planId }` → `{ sessionId, url }` |
| `GET /billing/checkout/:id` | ADMIN | Tenant-owned checkout and projected subscription status |
| `POST /billing/portal` | ADMIN | → `{ url }` (Stripe customer portal) |
| `GET /billing/invoices` · `GET /billing/invoices/:id` | ADMIN | Invoices (`?status=`), detail with lines + payments |
| `GET /payments` · `GET /payments/:id` | ADMIN | Payments (`?status=`) — read-only |
| `GET /entitlements` | user | Plan, features, limits, usage (`users`, `pendingInvitations`) |
| `GET /audit-logs` | ADMIN + plan feature `auditLog` | Company audit trail. Filters: `action`, `entityType`, `actorType` (`USER`/`SYSTEM`/`STRIPE`), `from` (inclusive), `to` (exclusive), ISO dates |
| `POST /webhooks/stripe` | Stripe signature | See [webhooks.md](webhooks.md) |
| `GET /admin/metrics` | SUPER_ADMIN | Subscriptions by status, MRR per currency, webhook failures / stuck events, companies with duplicate subscriptions, `lastReconciliation` (`at`, `trigger` manual/scheduled, `summary`) |
| `GET /admin/companies` | SUPER_ADMIN | Tenants (`?search=&includeDeactivated=`) with current subscription |
| `POST /admin/companies/:id/deactivate` · `/reactivate` | SUPER_ADMIN | Soft delete / restore a tenant |
| `GET /admin/webhook-events` · `/:id` | SUPER_ADMIN | Webhook console (`?status=&type=`) |
| `POST /admin/webhook-events/:id/retry` | SUPER_ADMIN | Re-process a FAILED or stuck-PENDING event |
| `GET /admin/audit-logs` | SUPER_ADMIN | Platform audit trail (`?companyId=&action=&entityType=&actorType=&from=&to=`) |
| `POST /admin/reconciliation/run` | SUPER_ADMIN | Stripe → local re-sync report |
| `GET /health` | public, unversioned | 200 `{ status: "ok" }` or 503 |
| `GET /` | public, unversioned | "Hello World!" (kept for compatibility) |

## Error codes

`AUTH_REQUIRED`, `INVALID_TOKEN`, `INVALID_CREDENTIALS`, `ACCOUNT_DEACTIVATED`, `INVALID_REFRESH_TOKEN`, `REFRESH_TOKEN_REUSED`, `INVALID_OR_EXPIRED_TOKEN`, `EMAIL_ALREADY_VERIFIED`, `EMAIL_ALREADY_REGISTERED`, `SAME_EMAIL`, `INVITATION_NOT_FOUND`, `INVITATION_ALREADY_PENDING`, `INVITATION_NOT_PENDING`, `INVALID_OR_EXPIRED_INVITATION`, `INVITATION_RESEND_TOO_SOON`, `INVITATION_DAILY_LIMIT`, `INVALID_MFA_TOKEN`, `INVALID_MFA_CODE`, `MFA_TEMPORARILY_LOCKED`, `MFA_ALREADY_ENABLED`, `MFA_NOT_ENABLED`, `MFA_SETUP_REQUIRED`, `MFA_ENROLLMENT_REQUIRED`, `MFA_REQUIRED_FOR_ROLE`, `MFA_REQUIRED_FOR_ACTION`, `CANNOT_RESET_OWN_MFA`, `INSUFFICIENT_ROLE`, `VALIDATION_ERROR`, `UNIQUE_CONSTRAINT_VIOLATION`, `NOT_FOUND`, `USER_NOT_FOUND`, `CANNOT_CHANGE_OWN_ROLE`, `CANNOT_DELETE_SELF`, `PROTECTED_ACCOUNT`, `PLAN_LIMIT_REACHED`, `FEATURE_NOT_AVAILABLE`, `PLAN_NOT_FOUND`, `PLAN_NAME_TAKEN`, `PLAN_NOT_PURCHASABLE`, `SUBSCRIPTION_ALREADY_ACTIVE`, `NO_ACTIVE_SUBSCRIPTION`, `SUBSCRIPTION_NOT_CANCELING`, `ALREADY_ON_PLAN`, `NO_BILLING_ACCOUNT`, `INVOICE_NOT_FOUND`, `PAYMENT_NOT_FOUND`, `PAYMENT_PROVIDER_REJECTED`, `PAYMENT_PROVIDER_ERROR`, `PAYMENT_PROVIDER_UNAVAILABLE`, `WEBHOOK_SIGNATURE_MISSING`, `WEBHOOK_SIGNATURE_INVALID`, `WEBHOOK_EVENT_IN_PROGRESS`, `WEBHOOK_PROCESSING_FAILED`, `WEBHOOK_EVENT_NOT_RETRYABLE`, `COMPANY_NOT_FOUND`, `CANNOT_DEACTIVATE_OWN_COMPANY`, `UNHEALTHY`, `INTERNAL_ERROR`.

## Sign-in with two-factor (client flow)

```mermaid
sequenceDiagram
  participant C as Client
  participant API
  C->>API: POST /auth/login { email, password }
  alt two-factor off
    API-->>C: 200 { accessToken, refreshToken, user }
  else two-factor on
    API-->>C: 200 { mfaRequired: true, mfaToken, expiresIn: 300 }
    C->>API: POST /auth/login/mfa { mfaToken, code }
    API-->>C: 200 { accessToken, refreshToken, user } (401 wrong code, 429 locked)
  end
```

A SUPER_ADMIN without two-factor gets `403 MFA_ENROLLMENT_REQUIRED` from every route except `GET /auth/me`, `POST /auth/logout`, `POST /auth/change-password`, `POST /auth/resend-verification` and `POST /auth/mfa/setup|enable`. The client should send them to the two-factor setup screen.

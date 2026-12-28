# Security

## Controls in place

| Threat | Control | Verified by |
|---|---|---|
| Unauthenticated access | Global `JwtAuthGuard`; routes are private unless `@Public()` | `auth.e2e-spec.ts` |
| Stolen / forged tokens | HS256 with a secret of ≥ 32 characters validated at boot; 15-minute access tokens; user and company reloaded per request; role taken from the database, not the token | `auth.e2e-spec.ts` (forged token, role from DB, deleted user) |
| Stolen refresh tokens | Opaque 384-bit tokens stored as SHA-256; single use. Replay of a *rotated* token outside a 10-second double-submit grace window revokes every session and is audited. Tokens revoked by a password change or deactivation are simply dead, with no false theft alarm. Rotation and "sign out everywhere" lock the user row, so a rotation in flight can't slip a token past a revocation | `auth.e2e-spec.ts` (reuse, grace, bulk sign-out, concurrent refresh) |
| Sessions surviving a sign-out-everywhere | `User.sessionsValidFrom`: password change/reset, admin password set, two-factor enable/reset and token theft also reject every access token issued before that moment, not just refresh tokens | `account-security.e2e-spec.ts` |
| Account recovery abuse | Reset links: 256-bit, single use, stored as SHA-256, 30-minute expiry, bound to the address they were sent to, only the newest works, one email per account per minute. The forgot-password answer and timing don't reveal whether an account exists (the lookup runs after the response). A reset, a password change or an email change voids older links | `account-security.e2e-spec.ts` (password reset) |
| Unverified email addresses | Verification link on sign-up, invitation and every email change; a link sent to a previous address can't verify the new one. Informational (`emailVerified`), not a sign-in gate, so existing accounts keep working | `account-security.e2e-spec.ts` (email verification) |
| Stolen or guessed passwords | Optional two-factor (TOTP, RFC 6238), **required for SUPER_ADMIN**. Secrets encrypted with AES-256-GCM (key from `MFA_ENCRYPTION_KEY` via HKDF); a code is never accepted twice; ±30 s drift; 10 single-use recovery codes stored as keyed hashes (HMAC); five wrong codes on **any** route that checks a code lock it for 15 minutes; a pending sign-in challenge dies when the password changes. Turning two-factor on or off needs the password | `totp.spec.ts`, `secret-box.spec.ts`, `account-security.e2e-spec.ts` |
| Unnoticed takeover | Security notices by email: password changed/reset/set by an admin, sign-in email changed (sent to the **old** address), two-factor on/off/reset, recovery codes regenerated | `account-security.e2e-spec.ts` (security notices) |
| Invitation abuse | Link tokens: 256-bit, stored as SHA-256, single use (conditional claim bound to the token), expire after `INVITATION_TTL_DAYS`; a resend kills the previous link. Role limited to ADMIN/USER. Tenant-scoped (404 across companies). Seats reserved under the company lock. One email per invitation per minute and 100 per company per day. Invitations for an address that gets an account elsewhere are retired automatically | `invitations.e2e-spec.ts` |
| Account takeover via email change | Needs the password; nothing changes until the link sent to the **new** address is opened; the current address is notified at request and at change; any password change/reset or sign-out-everywhere cancels a pending change | `account.e2e-spec.ts` |
| Stolen access token minting sessions | "Sign out other devices" requires this device's refresh token, not just an access token | `account.e2e-spec.ts` |
| Admin stripping a colleague's two-factor | Only an ADMIN who has two-factor on can reset a member's; never their own through that route; SUPER_ADMIN accounts are out of reach; the member is emailed and signed out | `account-security.e2e-spec.ts` |
| Password disclosure | bcrypt (cost 12 by default); global Prisma `omit` of `password`, `mfaSecret` and `mfaRecoveryCodes`; never logged or echoed in validation errors; emails are masked in logs | `users.e2e-spec.ts`, `joi-validation.pipe.spec.ts`, `account-security.e2e-spec.ts` |
| Legacy plaintext passwords | Login refuses non-bcrypt values; `passwords:hash-legacy` script invalidates them | `auth.e2e-spec.ts` |
| Brute force | Stricter `AUTH_THROTTLE_LIMIT` on login, register, refresh, change-password, password reset, verification and two-factor routes; same error for unknown email and wrong password; constant-time dummy hash | `throttling.e2e-spec.ts` |
| Cross-tenant access (IDOR) | Every tenant query filters by the authenticated `companyId`; foreign ids return 404 | `tenant-isolation.e2e-spec.ts` |
| Privilege escalation | Minimum-role guard; SUPER_ADMIN not assignable through the API; no changing your own role; platform accounts protected | `users.e2e-spec.ts` |
| Mass assignment | Joi rejects unknown fields; tenant and role never come from the body | `auth.e2e-spec.ts`, `tenant-isolation.e2e-spec.ts` |
| Forged payments | `POST /payments` removed; payments only come from signature-verified webhooks | `app.e2e-spec.ts` |
| Webhook spoofing / replay | Stripe signature on the raw body (with the SDK's timestamp tolerance); unique event id | `webhooks.e2e-spec.ts` |
| Open redirect via checkout | Success, cancel and return URLs built on the server from `FRONTEND_URL` | `billing.e2e-spec.ts` |
| Plan limit bypass by racing | Company row lock (`SELECT … FOR UPDATE`) around the seat check | `users.e2e-spec.ts` (5 concurrent requests) |
| Information leakage | Generic 500 body; Stripe errors mapped; no stack traces; `x-powered-by` off; helmet headers | `all-exceptions.filter.spec.ts`, `app.e2e-spec.ts` |
| Cross-origin abuse | CORS allow-list (`FRONTEND_URL` + `CORS_ORIGINS`) | `app.e2e-spec.ts` |
| Misconfiguration | Boot-time validation of every variable (prefixes, lengths, URLs) | `env.validation.spec.ts` |
| Vulnerable dependencies | Unused packages removed; `npm audit` clean at release; CI fails on critical advisories | CI `quality` job |
| Accountability | Audit log for auth, user, plan, subscription, invoice, payment and admin actions, with `requestId`. In a tenant's view, platform operators appear as "Platform operator" without an email | `admin.e2e-spec.ts` |
| Double charging | One payable Checkout session per company (advisory lock + expiring open sessions); duplicate live subscriptions are detected and alerted | `billing.e2e-spec.ts`, `webhooks.e2e-spec.ts` |

## Immediate action required

The original archive contained a populated `.env` (database password, JWT secret, Gmail app password, Cloudinary secret, Stripe key). Rotate all of them; see [deployment.md](deployment.md#secrets-rotation-do-this-now). This release reads none of the old variable names, so a leftover `.env` cannot silently reuse them.

## Known limits (accepted, documented)

- **Access-token revocation has one-second granularity.** A token issued in the same second as a "sign out everywhere" survives until it expires (≤ `JWT_ACCESS_TTL`). API servers must keep their clocks in sync (NTP).
- **`POST /auth/mfa/setup` needs no password.** A stolen access token could overwrite a *pending* (not yet enabled) secret; the owner's `enable` then fails and they run setup again. Turning two-factor on or off always needs the password.
- **An ADMIN can set a member's password** (`PATCH /users/:id`) without the member's consent, as in 1.0. The member is signed out and emailed; if the member uses two-factor, the new password alone doesn't get anyone in.
- **A pending ADMIN invitation survives its inviter being demoted or removed.** Other admins see it in the invitation list and can revoke it.
- **A rare race can leave an invitation pending but unusable** (its address got an account elsewhere at the very moment it was being accepted). It holds a seat until it expires or an admin revokes it.
- **Email verification doesn't block sign-in.** Gate features on `emailVerified` in the client or with a guard if your product needs it.

## Recommended next steps (not implemented, by design)

- **Shared rate-limit storage** (Redis) once there is more than one API instance.
- **Explicit data-retention rules for audit logs** (for example 13 months).
- **WebAuthn / passkeys** as a second factor, if customers ask for phishing-resistant sign-in.

# Troubleshooting

| Symptom | Cause / fix |
|---|---|
| App exits at boot with `Config validation error` | A variable is missing or malformed; the message lists all of them. Compare with `.env.example`. The old names (`JWT_SECRET`, `STRIPE_KEY`, `BEARER_TOKEN`, …) are no longer read. |
| Hundreds of TypeScript errors like `Module '"@prisma/client"' has no exported member 'Role'` | The Prisma client was never generated (the install skipped scripts, or its postinstall failed). Run `npx prisma generate`, then start again. Run it again after every change to `schema.prisma`. |
| `"JWT_ACCESS_SECRET is still the .env.example placeholder"` (or `MFA_ENCRYPTION_KEY`) | Generate real values: `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"` (once per variable). |
| `"DEFAULT_MAX_USERS" must be a number` (1.2.1 and older) | Delete the empty `DEFAULT_MAX_USERS=` line from `.env`, or upgrade to 1.2.2 where empty means unlimited. |
| `Cannot find module 'dist/main'` | Build first (`npm run build`). The entry point is `dist/main.js`. |
| Every webhook returns 400 `WEBHOOK_SIGNATURE_INVALID` | `STRIPE_WEBHOOK_SECRET` doesn't belong to this endpoint (each endpoint and each `stripe listen` session has its own `whsec_`), or a proxy is rewriting the body. The app must receive the raw bytes. |
| Webhooks return 500 and show `No company for Stripe customer …` | The customer wasn't created by this app, or the company was never linked. Fix the mapping (or use a dedicated Stripe account), then retry from `/admin/webhook-events/:id/retry`. |
| `No plan for Stripe product …` | A subscription uses a product that no plan references. Create or restore the plan with that product, then retry the event. |
| Checkout returns 409 `PLAN_NOT_PURCHASABLE` | The plan has no Stripe price (for example, it was inserted directly into the database). Create plans with `POST /plans`. |
| Checkout returns 409 `SUBSCRIPTION_ALREADY_ACTIVE` | Use `POST /subscriptions/current/change-plan` or the billing portal instead. |
| Success page never shows the subscription | Webhooks aren't arriving: check the Stripe dashboard → Webhooks → endpoint attempts, and `stripe listen` locally. |
| 429 on login during development | Raise `AUTH_THROTTLE_LIMIT` in `.env`. |
| e2e tests refuse to start | The `DATABASE_URL` database name must contain `test`, because the suite truncates every table. |
| Timestamps are hours off in raw SQL | The database session timezone isn't UTC. Prisma stores UTC; set the server to `timezone=UTC` and avoid `now()` in raw writes. |
| Users from the old version can't log in | Their plaintext passwords were invalidated by `passwords:hash-legacy` (or are refused at login). They can use "Forgot password" (1.1.0+), or an admin sets a new password with `PATCH /users/:id`. |
| No reset or verification emails arrive | `SMTP_URL` is empty (the API logs `SMTP_URL is not set` at boot and only logs emails), or the SMTP provider rejected the sender: `MAIL_FROM` must be a verified sender/domain at your provider. Failures are logged as `background task failed` and sent to Sentry. |
| "Forgot password" sends nothing the second time | At most one reset email per account per minute, on purpose. |
| Reset/verification link says `INVALID_OR_EXPIRED_TOKEN` | Links are single use, expire (`PASSWORD_RESET_TTL_MINUTES`, `EMAIL_VERIFICATION_TTL_HOURS`), only the newest works, and a password or email change voids older ones. Request a new one. |
| Invitation link says `INVALID_OR_EXPIRED_INVITATION` | It expired (`INVITATION_TTL_DAYS`), was revoked, already used, re-sent (only the newest link works), or the address got an account elsewhere. The admin can resend it from the Team page. |
| "Invite" returns `403 PLAN_LIMIT_REACHED` although the team isn't full | Pending invitations hold seats. Revoke unused ones (`GET /invitations?status=pending`) or upgrade. |
| `409 EMAIL_ALREADY_REGISTERED` when inviting | An address belongs to one company. That person must use another address, or be removed from their current company first. |
| SUPER_ADMIN gets `403 MFA_ENROLLMENT_REQUIRED` everywhere | Expected until two-factor is set up: `POST /auth/mfa/setup`, then `POST /auth/mfa/enable { password, code }`. |
| A user lost their phone and their recovery codes | Their company ADMIN (with two-factor on) calls `DELETE /users/:id/mfa`. For a SUPER_ADMIN or an admin locked out themselves: verify their identity, then `npm run mfa:reset -- <email>`. |
| `429 MFA_TEMPORARILY_LOCKED` | Five wrong codes; wait until `details.retryAt` (15 minutes). Check the authenticator app's clock is automatic. |
| Every authenticator code is rejected after a deploy | `MFA_ENCRYPTION_KEY` changed. Restore the previous value, or reset two-factor for every user (`mfa:reset`). |

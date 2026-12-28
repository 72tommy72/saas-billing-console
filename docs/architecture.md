# Architecture

A **NestJS modular monolith**. Each feature module owns its controller, service and validation schemas. Services talk to Prisma directly; there is no extra repository layer, because the domain logic doesn't need one. All Stripe access goes through a single adapter (`StripeService`), so provider concerns stay out of domain services and tests can swap in a fake.

## Module map

```mermaid
flowchart LR
  subgraph Global
    Prisma[PrismaModule]
    Stripe[StripeModule<br/>StripeService]
    Audit[AuditModule]
    Auth[AuthModule<br/>JWT, tokens, passwords,<br/>reset, verification, MFA, notices]
    Mail[MailModule<br/>SMTP or log]
  end
  Background[BackgroundModule<br/>fire-and-forget tasks]
  Auth --> Background & Mail
  Users[UserModule] --> Ent[EntitlementsModule]
  Invites[InvitationModule<br/>invite, accept] --> Ent
  Company[CompanyModule]
  Plans[PlanModule]
  Subs[SubscriptionModule<br/>SubscriptionSyncService]
  Billing[BillingModule<br/>checkout, portal, InvoiceSyncService]
  Payments[PaymentModule<br/>PaymentSyncService]
  Webhooks[WebhookModule<br/>WebhookService, StripeEventHandlers] --> Subs & Billing & Payments
  Admin[AdminModule<br/>metrics, tenants, reconciliation] --> Webhooks & Subs
  Health[HealthModule]
```

## Request pipeline

```mermaid
sequenceDiagram
  participant C as Client
  participant MW as Express middleware
  participant G as Guards
  participant P as JoiValidationPipe
  participant Ctl as Controller
  participant S as Service
  participant DB as PostgreSQL
  C->>MW: HTTP request
  MW->>MW: request id + request context (AsyncLocalStorage), helmet, CORS, JSON body (raw body kept)
  MW->>G: ThrottlerGuard (stricter limit on auth routes)
  G->>G: JwtAuthGuard: verify JWT, reload user + company (deleted/deactivated -> 401)
  G->>G: RolesGuard: @RequireRole minimum role (403)
  G->>G: EntitlementGuard (only with @RequireFeature)
  G->>P: validate body/query/params, return the converted value
  P->>Ctl: typed input + @CurrentUser()
  Ctl->>S: tenant id always comes from the authenticated user
  S->>DB: tenant-scoped Prisma queries (transactions for multi-row writes)
  S-->>C: JSON (errors: one envelope from AllExceptionsFilter)
```

- **Authentication is on by default.** Every route requires a bearer token unless it is marked `@Public()` (register, login, refresh, public plans, Stripe webhook, health, `GET /`).
- **Tenant context is never taken from the request body.** Controllers pass `@CurrentUser()` to services, and services filter by `actor.companyId`.
- **Errors** share one envelope: `{ statusCode, error, message, code?, details?, requestId, path, timestamp }`. Prisma errors are mapped: P2002 → 409, P2025 → 404, P2003 → 409. Unknown errors become a generic 500, logged with a stack trace and reported to Sentry.

## Key design decisions

| Decision | Why |
|---|---|
| Stripe is the source of truth for subscription, invoice and payment state | Stripe does the billing math, retries and dunning. Local tables are a projection, rebuilt from events or from reconciliation. |
| Payments can only be created by verified webhooks | The old `POST /payments` let anyone write "succeeded" payments. |
| Store every webhook first, with a unique `stripeEventId` | Stripe delivers at least once; the unique constraint gives exactly one applied effect, even under concurrency. |
| Prepare invoice data outside the transaction | Invoice line reads do not hold write locks; event writes still commit atomically. |
| Subscription reads and writes share a per-Stripe-ID advisory lock | Stripe event delivery is unordered. The lock covers the provider read or API mutation and local projection, including when no local row exists. Reconciliation fetches again after acquiring it. |
| Invoice lifecycle guard + `lastEventAt`; monotonic payments | Invoices never move backwards; success is never downgraded; refunds only grow. |
| `SELECT … FOR UPDATE` on every synced row | Parallel deliveries of different events for one object are applied one after the other. |
| Per-company advisory lock around Checkout | Requests serialize, expire older links, and stop when Stripe cannot rule out an earlier subscription. The provider calls are deliberately inside a bounded transaction. |
| Money as integer minor units | Floating point cannot represent money exactly. Matches Stripe's `unit_amount`. |
| Plans map to Stripe products; prices are immutable | Re-pricing never changes what existing subscribers pay. The plan resolves by product, so old prices still map. |
| Access token (15 min) + rotating refresh token | Short blast radius for stolen access tokens. Refresh reuse detection catches stolen refresh tokens. |
| User reloaded on every request | Role changes, deletions and company deactivation take effect immediately. It costs one primary-key query. |
| Joi as the single contract source | The same schema validates the request and generates the OpenAPI body (`joi-to-swagger`), so docs can't drift. |
| Emails sent after the response, in-process (`BackgroundTasks`) | Account enumeration can't use response timing, a slow SMTP server can't slow the API, and pending sends are awaited on shutdown. A lost email is recoverable by the user (resend / forgot password), so a durable queue isn't needed yet. |
| Two-factor as TOTP implemented on `node:crypto` | RFC 6238 is ~60 lines and is tested against the RFC vectors; no dependency to audit. Secrets are encrypted (AES-GCM) with a key separate from the JWT secret. |
| Credential flows lock the `User` row first | Refresh rotation, sign-out-everywhere, emailed tokens and two-factor checks for one user are serialised, with one global lock order (User → tokens), so there are no lost updates and no deadlocks. |
| No Redis / queue / microservices | No measured need yet. Webhook work is small and transactional; the in-memory throttler suits a single instance. See "When to add infrastructure" in [deployment.md](deployment.md#scaling-out). |

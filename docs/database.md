# Database

PostgreSQL through Prisma 6. The schema is `prisma/schema.prisma`; migrations live in `prisma/migrations`.

## Entity-relationship diagram

```mermaid
erDiagram
  Company ||--o{ User : has
  Company ||--o{ Invitation : "pending seats"
  User ||--o{ Invitation : "invited"
  Company ||--o{ Subscription : has
  Company ||--o{ Invoice : has
  Company ||--o{ Payment : has
  Company ||--o{ AuditLog : "scoped to"
  User ||--o{ RefreshToken : has
  User ||--o{ UserToken : "emailed links"
  User ||--o{ AuditLog : "acted"
  Plan ||--o{ Subscription : "sold as"
  Subscription ||--o{ Invoice : bills
  Invoice ||--o{ InvoiceLineItem : contains
  Invoice ||--o{ Payment : "settled by"

  Company { uuid id PK; text email UK; text stripeCustomerId UK; timestamp deletedAt }
  User { uuid id PK; text email UK; text password "bcrypt"; enum role; uuid companyId FK; timestamp emailVerifiedAt; timestamp sessionsValidFrom; text mfaSecret "AES-GCM"; timestamp mfaEnabledAt; text[] mfaRecoveryCodes "HMAC" }
  RefreshToken { uuid id PK; text tokenHash UK "sha256"; timestamp expiresAt; timestamp revokedAt }
  UserToken { uuid id PK; enum purpose; text tokenHash UK "sha256"; text email "bound address"; timestamp expiresAt; timestamp usedAt }
  Invitation { uuid id PK; uuid companyId FK; text email; enum role; text tokenHash UK "sha256"; enum status; timestamp expiresAt; timestamp lastSentAt }
  Plan { uuid id PK; text name UK; int unitAmount "minor units"; text currency; enum interval; json features; text stripeProductId UK; text stripePriceId UK }
  Subscription { uuid id PK; text stripeSubscriptionId UK; enum status; int unitAmount "snapshot"; bool cancelAtPeriodEnd; timestamp currentPeriodEnd; timestamp lastEventAt }
  Invoice { uuid id PK; text stripeInvoiceId UK; enum status; int total; int amountPaid; int amountRemaining; timestamp lastEventAt }
  InvoiceLineItem { uuid id PK; uuid invoiceId FK; int amount; text description }
  Payment { uuid id PK; text stripePaymentId UK "PaymentIntent"; enum status; int amount; int amountRefunded; timestamp lastEventAt }
  WebhookEvent { uuid id PK; text stripeEventId UK; enum status; int attempts; json payload; text lastError }
  AuditLog { uuid id PK; enum actorType; text action; text entityType; text entityId; json metadata; text requestId }
```

## Conventions

- **Money:** `Int` in the currency's minor unit (`1999` = $19.99), with a lowercase ISO 4217 currency. Zero-decimal currencies (JPY, KRW, …) follow Stripe's convention, where the amount is already in whole units.
- **Statuses:** Postgres enums that mirror Stripe's values: `SubscriptionStatus`, `InvoiceStatus`, `PaymentStatus`, `WebhookEventStatus`. `UserTokenPurpose` is `PASSWORD_RESET`, `EMAIL_VERIFICATION` or `EMAIL_CHANGE`; `InvitationStatus` is `PENDING`, `ACCEPTED` or `REVOKED` (a pending invitation past `expiresAt` is reported as `EXPIRED`).
- **Timestamps:** Prisma writes **UTC** into `timestamp(3) without time zone`. Keep the server timezone at UTC. Never write timestamps from raw SQL with `now()`, because it follows the session timezone. (The test suite caught exactly this on a server set to `Africa/Cairo`.)
- **Retention:** billing rows (`Subscription`, `Invoice`, `Payment`) use `ON DELETE RESTRICT` towards Company. Companies are soft-deleted (`deletedAt`), and billing history is never deleted.
- **Secrets:** `User.password` (bcrypt), `User.mfaSecret` (AES-256-GCM) and `User.mfaRecoveryCodes` (HMAC-SHA256) are omitted from every query by default (`PrismaService` global `omit`); code that needs them selects them explicitly. Refresh tokens and emailed tokens are stored as SHA-256 hashes.
- **Row locks:** seat changes lock the `Company` row first; flows that change a user's credentials or sessions lock the `User` row first, then refresh-token or emailed-token rows. Both use `FOR NO KEY UPDATE`, so inserts that only reference the row (audit entries) are never blocked. Keep that order in new code to stay deadlock-free (`src/common/locks.ts`).

## Indexes

| Index | Serves |
|---|---|
| `User(companyId, createdAt)` | tenant user list (newest first), seat count |
| `Payment(companyId, createdAt)`, `Invoice(companyId, createdAt)`, `AuditLog(companyId, createdAt)` | tenant lists, keyset pagination |
| `Subscription(companyId, status)` | current subscription and entitlement checks |
| `Invoice(stripeSubscriptionId)`, `Invoice(subscriptionId)`, `Payment(invoiceId)`, `Payment(userId)`, `Subscription(planId)` | foreign-key lookups and joins |
| `WebhookEvent(status, createdAt)`, `WebhookEvent(type)` | admin webhook console |
| `UserToken(userId, purpose)` | "only the newest link works", resend cool-down |
| `Invitation(companyId, status)`, `Invitation(companyId, createdAt)` | seat counting, duplicate check, admin list |
| Unique: `stripeCustomerId`, `stripeSubscriptionId`, `stripeInvoiceId`, `stripePaymentId`, `stripeEventId`, `stripeProductId`, `stripePriceId`, `tokenHash`, emails, plan name | idempotency and integrity |

The measured effect is in [performance.md](performance.md).

## Migrations

| Migration | Content |
|---|---|
| `20250722092111_init` | original tables |
| `20250722114044_add_payment_model` | original Payment table |
| `20260924100000_core_hardening` | Company profile, `stripeCustomerId` (backfilled), soft delete; RefreshToken; AuditLog; tenant index on User |
| `20260924100100_billing_domain` | integer money, status enums, unique Stripe ids, Invoice + InvoiceLineItem, WebhookEvent, RESTRICT on billing FKs |
| `20260925160000_team_invitations` (1.2.0) | `Invitation` table + `InvitationStatus` enum; `EMAIL_CHANGE` token purpose. Additive only |
| `20260925090000_account_security` (1.1.0) | `User.emailVerifiedAt`, `sessionsValidFrom`, two-factor columns; `UserToken` table + `UserTokenPurpose` enum. Additive only: existing users are unchanged (not marked verified, no two-factor) |

The two new migrations are **non-destructive**:
- Float amounts become `ROUND(x*100)`.
- Free-text statuses are mapped onto the enums.
- Duplicate Stripe ids are renamed with the suffix `__legacy_duplicate__<id>`, never deleted.
- The old free-text `Payment.invoiceId` is kept as `legacyInvoiceRef`.
- Payment rows created by the removed `POST /payments` keep `lastEventAt IS NULL`, which is how they can be told apart from Stripe-verified payments.

Workflow:

```bash
npm run db:migrate:dev -- --name <change>   # development: edit schema.prisma, generate a migration
npm run db:migrate                          # every environment: apply pending migrations
```

CI fails when the migrations don't produce exactly `schema.prisma` (`prisma migrate diff --exit-code`). Production changes should follow **expand → migrate code → contract**, so every release can be rolled back.

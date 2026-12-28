# Billing flows

All amounts are integers in the currency's minor unit (e.g. cents).

## 1. Sign-up → first subscription

```mermaid
sequenceDiagram
  participant U as Company admin
  participant API
  participant S as Stripe
  participant DB
  U->>API: POST /auth/register (company + admin)
  API->>DB: Company + ADMIN user (transaction)
  U->>API: POST /billing/checkout { planId }
  API->>DB: plan active? no blocking subscription?
  API->>S: create Customer (idempotency key per company) -> save Company.stripeCustomerId
  API->>API: per-company advisory lock (one checkout at a time)
  API->>S: expire earlier sessions; stop on uncertainty
  API->>S: check for unresolved earlier payments and existing subscriptions
  API->>S: create Checkout Session (mode=subscription, trial on first subscription only)
  API-->>U: { url }  -> browser redirects to Stripe
  U->>S: pays
  S-->>API: checkout.session.completed / customer.subscription.created / invoice.* / invoice_payment.paid
  API->>DB: Subscription ACTIVE (or TRIALING), Invoice PAID, Payment SUCCEEDED
  U->>API: GET /subscriptions/current, GET /entitlements
```

**Replacing a Checkout session.** Requests from this API serialize per company. It expires earlier open subscription sessions, stops if expiry is uncertain, then checks Stripe itself for a blocking subscription or an unresolved completed session before issuing a replacement. The create idempotency key is stable for the same customer and predecessor session so an ambiguous retry does not create another session within Stripe's retention window. This does not control sessions/subscriptions created outside this API, and a provider outage can temporarily prevent checking out. Reconciliation and duplicate-subscription reporting are still needed; refunds are not automatic.

**Returning to the console.** The success URL alone does not indicate payment. `GET /billing/checkout/:id` verifies the Stripe customer belongs to the caller's company, then checks the matching local subscription. The browser shows confirmed only when the session is complete and the same subscription is active or trialing; otherwise it keeps a pending state for a bounded wait.

The success page (`FRONTEND_URL/billing/success?session_id=...`) should poll `GET /subscriptions/current` until it returns 200. The subscription appears as soon as the webhook is processed, usually within seconds.

## 2. Renewal

Stripe creates and charges the next invoice. The events `invoice.created`, `invoice.finalized`, `invoice.paid`, `invoice_payment.paid` and `customer.subscription.updated` (new period) update the local projection. No scheduler is needed.

## 3. Failed payment (dunning)

1. `payment_intent.payment_failed` records a `FAILED` payment with the decline message.
2. `invoice.payment_failed` records the attempt count and next retry date on the invoice.
3. `customer.subscription.updated` moves the subscription to `PAST_DUE`. **Access continues** during the retry period.
4. Stripe Smart Retries try again. On success, the same payment row becomes `SUCCEEDED`, because it is keyed by PaymentIntent.
5. When retries are exhausted, Stripe marks the subscription `UNPAID` or `CANCELED`, depending on your dashboard settings, and access ends.

| Status | Entitled to plan features? |
|---|---|
| TRIALING, ACTIVE | yes |
| PAST_DUE | yes (grace period while Stripe retries) |
| UNPAID, PAUSED, CANCELED, INCOMPLETE, INCOMPLETE_EXPIRED | no |

## 4. Cancel / resume

- `POST /subscriptions/current/cancel` with `{ atPeriodEnd: true }` (the default) sets `cancel_at_period_end`. Access continues until the period ends, then `customer.subscription.deleted` sets `CANCELED`.
- `{ atPeriodEnd: false }` cancels immediately.
- `POST /subscriptions/current/resume` clears a scheduled cancellation.

## 5. Upgrade / downgrade

`POST /subscriptions/current/change-plan { planId }` swaps the subscription item's price using `proration_behavior=create_prorations`. Stripe adds the proration to the next invoice. The API applies the updated subscription immediately, and the webhooks that follow are idempotent.

## 6. Refunds

Refunds are issued in the Stripe dashboard (or through the Stripe API). `charge.refunded` marks the payment `PARTIALLY_REFUNDED` or `REFUNDED` and records `amountRefunded`.

## 7. Re-pricing a plan

`PATCH /plans/:id { unitAmount }` creates a **new** Stripe price, makes it the product's default, and archives the old one. New subscribers pay the new price. Existing subscribers keep theirs until they change plan. `Subscription.unitAmount` and `stripePriceId` hold what each company actually pays, which is what MRR uses.

## 8. Entitlements

`Plan.features` is a flat JSON map:

```json
{ "maxUsers": 10, "auditLog": true, "apiAccess": true, "supportTier": "priority" }
```

- `maxUsers` is enforced when users are added or invited. **Pending invitations hold a seat** until they are accepted, revoked or expire, so `users + pendingInvitations` can't exceed the limit. Accepting uses the seat its invitation held; if the plan shrank in the meantime, acceptances are first come, first served. The company row is locked for every seat change, so concurrent requests cannot exceed the limit. Without an entitled plan the limit falls back to `DEFAULT_MAX_USERS` (unlimited if unset).
- A feature is **enabled** when its value is `true`, a positive number or a non-empty string.
- Protect routes with `@RequireFeature('featureKey')`. The company audit log (`GET /audit-logs`) requires `auditLog`.
- `GET /entitlements` returns the plan, features, limits and current usage, which the frontend uses to show upgrade prompts.

## 9. Reconciliation (safety net)

`POST /admin/reconciliation/run`, or `npm run reconcile` as a nightly job, walks every Stripe subscription through the same sync code as the webhooks. It reports:
- subscriptions it created or updated;
- Stripe subscriptions it couldn't map (unknown customer or plan);
- local subscriptions that Stripe no longer knows about.

It is safe to run repeatedly.

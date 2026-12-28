# Stripe webhooks

Endpoint: `POST /api/v1/webhooks/stripe`. It is public; authenticity comes from the `Stripe-Signature` header, which is verified against the **raw** request body.

## Events

Configure the Stripe endpoint with API version **2025-08-27.basil** and subscribe to exactly these events (`HANDLED_STRIPE_EVENTS` in `src/modules/webhook/stripe-event.handlers.ts`):

| Event | Effect |
|---|---|
| `checkout.session.completed` | Links the Stripe customer to the company, fetches the subscription and syncs it |
| `customer.subscription.created` / `.updated` / `.deleted` / `.paused` / `.resumed` | Fetches the **current** subscription from Stripe and upserts it (status, price snapshot, period, cancellation) |
| `invoice.created` / `.finalized` / `.updated` / `.paid` / `.payment_failed` / `.voided` / `.marked_uncollectible` | Upserts the Invoice and its line items (fetches all lines when Stripe paginates them) |
| `invoice_payment.paid` | Records a SUCCEEDED Payment linked to the invoice (fetches the invoice first if it isn't synced yet) |
| `payment_intent.payment_failed` | Records or updates a FAILED Payment; never downgrades a later success |
| `charge.refunded` | Marks the payment PARTIALLY_REFUNDED / REFUNDED (refunded amount never decreases). A refund for one of our customers that arrives before its payment fails (500), so Stripe redelivers it later |

Any other event is stored with status `IGNORED`.

## Pipeline

```mermaid
stateDiagram-v2
  [*] --> Verify: POST with Stripe-Signature
  Verify --> Rejected400: bad or missing signature
  Verify --> Claim: valid
  Claim --> Duplicate200: already PROCESSED / IGNORED
  Claim --> InProgress409: PENDING, lock still fresh (Stripe retries later)
  Claim --> PENDING: new event (insert) or re-claim FAILED / stale PENDING
  PENDING --> Prepare: invoice reads (outside the DB transaction)
  Prepare --> Apply: one DB transaction, subscription lock + read, all writes + status update
  Apply --> PROCESSED
  Apply --> IGNORED: unhandled type / not our customer
  Prepare --> FAILED: error
  Apply --> FAILED: error (transaction rolled back)
  FAILED --> [*]: 500 returned, Stripe retries (up to 3 days)
```

### Guarantees

- **At most one applied effect per event.** `WebhookEvent.stripeEventId` is unique. Concurrent deliveries race on the insert and only the winner processes. A redelivery of a finished event gets `200 { duplicate: true }`.
- **Never acknowledged unless finished.** While another worker holds the event (PENDING, lock still fresh), redeliveries get `409 WEBHOOK_EVENT_IN_PROGRESS`, so Stripe keeps retrying. If that worker dies, the event is not lost.
- **Atomic.** All writes for one event, including the status change to PROCESSED, commit or roll back together. A failure leaves no partial state.
- **Retry-safe.** A FAILED event is re-claimed on Stripe's next delivery. A PENDING event whose worker crashed is re-claimable after `WEBHOOK_STALE_LOCK_MINUTES` (default 5).
- **Order-independent.** Stripe does not guarantee order, and many events share the same `created` second. Three rules cover this:
  - *Subscriptions:* webhook processing locks the Stripe subscription ID before retrieving the current object, then writes before releasing the lock. Customer subscription mutations and reconciliation take the same lock, so concurrent fetches cannot commit older snapshots after newer ones. The transaction has a bounded timeout; a timed-out webhook is retried.
  - *Invoices:* strictly older events are skipped (`lastEventAt`), and an invoice never moves backwards in its lifecycle (draft → open → uncollectible → paid/void). A same-second `invoice.finalized` can't re-open a paid invoice.
  - *Payments:* success is never downgraded to failure, and the refunded amount only grows.
- **Row locks.** Every sync locks its row (`SELECT … FOR UPDATE`) inside the event's transaction, so parallel deliveries of *different* events for the same object are applied one after the other. A lost unique-key race when two events create the same object is re-run once, in process.
- **Business keys are unique too.** Duplicate objects are impossible even if two different events describe the same thing: `stripeSubscriptionId`, `stripeInvoiceId`, `stripePaymentId` (the PaymentIntent) and `Company.stripeCustomerId` all have unique constraints.
- **No secrets or PII in logs.** Only event id, type and outcome are logged. The full payload is stored in the database for replay.

### Tenant resolution

Events are mapped to a company by `Company.stripeCustomerId`. As a fallback, the `companyId` metadata that Checkout puts on the subscription is used. An event for an unknown customer or plan fails (500) and is visible in the admin console. Use a Stripe account dedicated to this product, or those failures will be noisy.

## Operating

- **Console:** `GET /api/v1/admin/webhook-events?status=failed`. Each event shows its `lastError` and the number of attempts.
- **Replay:** `POST /api/v1/admin/webhook-events/:id/retry` re-processes a FAILED event, or one stuck in PENDING past `WEBHOOK_STALE_LOCK_MINUTES`, from its stored payload, for example after fixing a plan mapping.
- **Alerting:** `GET /api/v1/admin/metrics` returns `webhooks.failedLast24h` and `webhooks.stuckPending`. Alert when either is above 0. Sentry (when configured) receives every processing failure, tagged with the event type.
- **Missed events:** run reconciliation (`npm run reconcile`).

## Local development

```bash
stripe listen --forward-to localhost:3000/api/v1/webhooks/stripe   # prints whsec_... -> STRIPE_WEBHOOK_SECRET
stripe trigger customer.subscription.created
```

Or use `docker compose --profile stripe up`.

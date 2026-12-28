# Taking a real card payment with Paymob

The console can take a card payment that really goes through a payment provider's
sandbox, from Egypt, where a Stripe account cannot be opened. This page is the exact
setup: what to get from Paymob, where it goes, and what is still simulated.

## Why Paymob and not Stripe

Stripe only opens accounts in the countries listed on
[stripe.com/global](https://stripe.com/global). Egypt is not on that list, not even in
the "Extended network" group (Côte d'Ivoire, Ghana, Kenya, Nigeria, South Africa), and
the page states payments there are not supported yet. Test mode is part of an account,
so it is not reachable either.

Paymob is an Egyptian gateway, has a documented sandbox, publishes test cards, and is
the provider the same author already uses for the Glow storefront. Its hosted checkout
takes the card, so no card data ever reaches this application.

## What is real and what is not

| Part | Status |
| --- | --- |
| Plan price, currency, interval | Read from the plan row, server-side. The browser cannot change the amount. |
| Payment intention | Real call to Paymob's Intention API with your test secret key. |
| Card entry, 3-D Secure | Real, on Paymob's hosted checkout page. |
| Payment confirmation | Real Paymob callback, HMAC-SHA512 verified before anything is written. |
| Subscription, invoice, payment rows | Written from that verified callback, in one transaction. |
| Replayed callback | Acknowledged and ignored; the transaction id is claimed once. |
| Renewals after the first period | **Not** taken by Paymob here. The subscription's period end is recorded, but nothing charges again. |
| Plan changes, proration, refunds | **Not** implemented against Paymob. |
| Customer portal | **Does not exist** with Paymob; the console says so instead of showing a dead button. |
| Emails | Whatever `SMTP_URL` is configured for; none are sent by default. |

The console shows the provider and the mode on the payments screen, the first-plan
screen and the subscription screen, so a test payment is never presented as money
received.

## 1. Get test credentials

1. Create a Paymob merchant account: <https://accept.paymob.com/portal2/en/register>
   (choose Egypt). An account starts in **Test mode**; test keys are usually available
   straight away, and full business verification is only needed for live keys.
2. In the dashboard, top-right toggle must read **Test**.
3. **Settings -> API Keys**: copy `Secret Key`, `Public Key` and `HMAC Secret`.
   Test secret keys start with `egy_sk_test_`, public keys with `egy_pk_test_`.
4. **Settings -> Payment Integrations**: copy the numeric **Integration ID** of the
   card integration in Test mode (for example `4569876`). Add wallets later the same
   way, comma-separated.

## 2. Point the app at Paymob

In `.env`:

```sh
PAYMENT_PROVIDER=paymob
PAYMOB_SECRET_KEY=egy_sk_test_...
PAYMOB_PUBLIC_KEY=egy_pk_test_...
PAYMOB_HMAC_SECRET=...
PAYMOB_INTEGRATION_IDS=4569876
PAYMOB_CURRENCY=EGP
API_PUBLIC_URL=https://your-tunnel.example.com
```

Stripe keys are not required in this mode and can be left empty.

`API_PUBLIC_URL` is where Paymob posts the callback. Paymob cannot reach `localhost`,
so for local work expose the API with a tunnel:

```sh
cloudflared tunnel --url http://localhost:3000
```

Put the `https://...trycloudflare.com` origin it prints into `API_PUBLIC_URL`, and
restart the API. The callback URL the app sends is
`{API_PUBLIC_URL}/api/v1/webhooks/paymob`. Nothing needs to be configured in the
Paymob dashboard, because the URL travels with each intention; if you prefer to set it
on the integration instead, use the same URL.

Plans must be priced in `PAYMOB_CURRENCY`. The demo seed prices them in EGP when
`PAYMENT_PROVIDER=paymob`; for a database that already holds USD plans, re-price them
in the plan editor, or the checkout refuses with `PLAN_CURRENCY_NOT_SUPPORTED`.

The company profile needs a phone number: Paymob requires one on every payment, and the
console asks for it rather than inventing one.

## 3. Pay with a test card

Start the API and the console as usual, then sign in as an admin, open the plan screen
and click **Continue to checkout**. The browser leaves for Paymob's hosted page.

Paymob's published test cards (from
[their docs](https://developers.paymob.com/paymob-docs/need-help/setup-guides/test-credentials)):

| Card number | Expiry | CVV | Holder |
| --- | --- | --- | --- |
| 5123456789012346 | 01/39 | 123 | Test Account |
| 4111111111111111 | 01/39 | 123 | Test Account |
| 5123450000000008 | 01/39 | 123 | Test Account (declines on some flows) |

After paying, Paymob redirects back to `/billing/success`. The screen polls the API
until the verified callback has created the subscription, then shows it as active. The
invoice and the payment appear on the invoices and payments screens.

## 4. Check it really happened

- The payment row carries the Paymob transaction id (`paymob:txn:<id>`).
- The subscription id is `paymob:sub:<reference>`, where the reference is the
  correlation id this app sent as `special_reference`.
- The callback is stored in the webhook console (`/admin/webhooks`) with its outcome:
  `PROCESSED` when it activated a subscription, `IGNORED` with a reason when it was a
  failed transaction, a duplicate, or a payment that did not match the plan price.
- Paymob's dashboard lists the same transaction in Test mode.

## When something goes wrong

| Symptom | Cause |
| --- | --- |
| `PAYMENT_PROVIDER_NOT_CONFIGURED` | One of the Paymob variables is empty. The boot log names the missing ones. |
| `PAYMENT_PROVIDER_REJECTED` with "Integration ID/Name does not exist" | The Integration ID is live while the keys are test, or belongs to another account. |
| `PLAN_CURRENCY_NOT_SUPPORTED` | The plan's currency is not `PAYMOB_CURRENCY`. |
| `COMPANY_PHONE_REQUIRED` | Add a phone number to the company profile. |
| Checkout succeeds but the subscription never activates | Paymob could not reach `API_PUBLIC_URL`. Check the tunnel, then look for a `FAILED` row in `/admin/webhooks` and retry it there. |
| Callback answers 400 `WEBHOOK_SIGNATURE_INVALID` | `PAYMOB_HMAC_SECRET` is not the one for this account, or the body was altered in transit. |

## Security notes

- No key is committed or shipped in the archive. Everything comes from `.env`.
- The card is entered on Paymob's page; this app never sees a card number.
- A callback is trusted only after the HMAC over the raw body matches, compared in
  constant time. The redirect parameters are used for display only.
- The amount is re-read from the plan and compared with the amount Paymob reports
  before any invoice is marked paid.

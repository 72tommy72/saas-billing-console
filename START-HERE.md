# Run the Billing Console demo

Use Node 22+, npm and Docker Desktop. The local simulator does not need a payment account and does not charge money.

To take a **real sandbox card payment** instead (Paymob, which works from Egypt), follow [docs/payments-paymob.md](docs/payments-paymob.md): five minutes of dashboard work, then the checkout button sends you to Paymob's hosted page and a verified callback activates the subscription. Stripe is the other provider and needs an account in a country Stripe supports; Egypt is not one.

From this folder, run:

```sh
npm ci
npm --prefix frontend ci
npm --prefix frontend run build
docker compose -f compose.demo.yml up -d --wait
npm run demo:prepare
npm run demo
```

Open **http://localhost:5173**. To see existing invoices, use the seeded local demo account `sara@acme.example` / `LocalDemo482!`. To try checkout, create a new company, pick a plan, and click **Complete simulated payment**. The API records the subscription, invoice and payment in the local database.

[Customer console documentation](docs/customer-console.md) covers the other screens, an existing local PostgreSQL instance, tests and real Stripe test mode. The demo database uses port `54329` so it does not interfere with a PostgreSQL service already on `5432`.

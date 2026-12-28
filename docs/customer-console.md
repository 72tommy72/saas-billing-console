# Customer billing console

The React/TypeScript console uses the supplied Billing Console designs and covers every screen in that export. Company admins get login, sign-up, two-step sign-in, password recovery, email confirmation, first plan, checkout success and cancellation, overview, subscription management, invoices, invoice detail, payments, team and invitations, company audit log, company settings, account security, and the invitation accept and email-change confirmation pages. Platform operators get a separate console with overview, companies, plans and plan editor, webhook events and event detail, platform audit log, and Stripe reconciliation. A public pricing page is served outside the signed-in shell.

Responsive CSS keeps the desktop layout and makes forms, navigation and tables usable on phones: tables become stacked labelled cards below 768px, and filter rows keep swipe with edge chevrons and fades. Desktop auth screens occupy exactly one viewport, so the page itself never scrolls and the card is centred; the form column scrolls on its own only when the window is genuinely short (for example 1280x600 or a landscape phone).

## Run the local demo

Requirements: Node 22+, npm, and Docker Desktop or another local PostgreSQL 16 server. The demo database and its default port `54329` are separate from the main project's database on `5432`.

From the project root, run these commands in PowerShell or Bash:

```sh
npm ci
npm --prefix frontend ci
npm --prefix frontend run build
docker compose -f compose.demo.yml up -d --wait
npm run demo:prepare
npm run demo
```

Open **http://localhost:5173** (use `localhost`, not `127.0.0.1`, for the browser's origin check). `npm run demo` starts the local API on `127.0.0.1:3099` and the console on `127.0.0.1:5173`. It prints local sign-up, verification and password reset email links instead of sending mail. Use Ctrl+C to stop the servers. `docker compose -f compose.demo.yml stop` stops the database and keeps demo data. If you already have a separate local database named `saas_demo`, set `DEMO_DATABASE_URL` before both demo commands instead of starting the Docker database. In PowerShell, set it with `$env:DEMO_DATABASE_URL = '<your local PostgreSQL URL>'`.

### Try it

- **Existing subscriber:** sign in with the local-only demo account `sara@acme.example` and `LocalDemo482!`. See the Acme workspace, Pro subscription, seats, invoices and linked payments. You can schedule cancellation, resume, or change between seed plans. The 9 seeded invoices include an open invoice and paid invoices.
- **First purchase:** create a new company account with a new name and an `example.com` address, choose a plan, and follow **Complete simulated payment**. The simulator signs a checkout event and invoice/payment events. Nest verifies and applies them to PostgreSQL. The success screen checks that the checkout belongs to this company and that the matching subscription projection is active before it shows confirmation. Open the invoice and download a PDF stamped as simulated. Use **Cancel checkout** on the simulator to see the real cancellation screen; it does not trigger a payment.
- **Real vs. simulated:** application auth, tenant scoping, API calls, persistence, verified-event ingestion, invoice/payment projection, entitlements and controls are real code. Checkout, card collection, funds movement, Stripe-hosted pages, refunds, tax, and proration effects are not simulated as real money. The local billing portal is an explicitly labeled placeholder. The demo signs events with a random local-only secret; its simulated sessions live in memory and reset on restart. Existing projected subscriptions and invoices remain in the database. No provider API calls or email delivery were required for the demo.

## Screens and what runs on real data

Every row below is served by the existing Nest API. "Live" means the screen reads and writes real records through the same endpoints the API documents; nothing on these screens is a mock.

| Screen | Route | Status |
| --- | --- | --- |
| Team and invitations | `/team` | Live: members, invite, resend, revoke, role change, remove member, reset 2FA, CSV export, seat cap from plan entitlements |
| Payments | `/payments` | Live and read-only: payment list, status filter, search, CSV, links to the invoice. The API exposes no refund or capture action |
| Company audit log | `/audit-log` | Live: filters, expandable payload, CSV. Locked with an upgrade notice when the plan lacks the `auditLog` entitlement |
| Company settings | `/settings` | Live: profile edit |
| Account security | `/settings/security` | Live: name, password change, email change with confirmation, MFA setup/enable/disable, recovery codes, sign out other sessions |
| Platform overview | `/admin` | Live: company and subscription metrics, MRR per currency, webhook failure counts |
| Companies | `/admin/companies` | Live: directory, search, deactivate/reactivate tenant |
| Plans and plan editor | `/admin/plans`, `/admin/plans/:id` | Live: catalogue, create, update, archive; entitlement keys and values are stored on the plan. In live mode the product and price are created at Stripe |
| Webhook console | `/admin/webhooks`, `/admin/webhooks/:id` | Live: event list, detail with the stored payload, re-process a failed event |
| Platform audit log | `/admin/audit` | Live: cross-tenant filters, CSV |
| Stripe reconciliation | `/admin/reconciliation` | Live: runs the reconciliation service and reports checked/created/updated/skipped/errors. In the simulator Stripe is simulated, so the report reflects the simulated catalogue |
| Pricing | `/pricing` | Live: public plan catalogue from `/plans` |
| Invitation accept | `/invitations/accept?token=…` | Live: previews the invitation, creates the account, signs the user in |
| Email change confirmation | `/confirm-email-change?token=…` | Live: applies the change, handles expired and invalid tokens |

Demo accounts: `sara@acme.example` / `LocalDemo482!` is the company admin. `ops@platform.example` / `LocalPlatform482!` is the seeded SUPER_ADMIN; its fixed TOTP secret is in `test/demo/seed.ts` if you want to add it to an authenticator app. The seed also creates a pending invitation for `newhire@acme.example`, a deactivated tenant, a past-due tenant, and one failed webhook event.

### Not exposed by the API, shown disabled or omitted

These are visible in the design export but have no endpoint, so the console either disables them with a title explaining why or leaves them out: personal API tokens and notification preferences (account tabs are shown disabled), plan "Sync from Stripe", payment method and card display, manual charge, MRR trend sparklines and per-currency deltas (the API returns MRR per currency, not a series), webhook stream telemetry such as latency and 24-hour reliability, platform "Export audit" and "Sync ledgers", the reconciliation execution-environment choice and live progress, team branding ("Replace logo"), the company tax jurisdiction block, a session list beyond the current device (the API does not enumerate sessions), and copying an audit request id.

The local Stripe is a simulator: no real keys, card, money or SMTP are involved. Real Stripe test mode is documented in [deployment.md](deployment.md) but was not verified for this handoff. Nothing is deployed.

## Use a real Stripe test account separately

Do not run `npm run demo` for live/test-account Stripe. Run the regular Nest API using `.env` and the instructions in [deployment.md](deployment.md), using `sk_test_…` keys, a Stripe test-mode product and price per plan, a correctly configured Customer Portal, and a verified webhook endpoint or Stripe CLI forwarder. Set `FRONTEND_URL=http://localhost:5173` for local testing. In `frontend/`, set `API_ORIGIN` to your regular API (default `http://127.0.0.1:3000`) and `CONSOLE_ORIGIN` to the actual browser origin, then run `npm run build` and `npm start`. Leave `BILLING_SIMULATOR` unset. The gateway does not expose the demo endpoints in that mode. Hosted Stripe and SMTP were not verified for this handoff.

The gateway keeps access and refresh tokens server-side. An HttpOnly, SameSite cookie contains only a random session identifier, and the gateway coalesces refresh requests for that session. A process restart signs users out. This is a single-process gateway, not a shared session store. Before an internet-facing deployment, use HTTPS, configure a private upstream and per-client rate limiting, and replace the in-memory session store with one appropriate to your deployment. The application does not publish real support or certification claims from the mockups.

## Development and checks

- `frontend/src/modules/` holds screen-specific views and controllers, `frontend/src/api/` holds the typed wire contracts/client, `frontend/src/components/` has shared layout and state components, and `frontend/server/` is the same-origin gateway. Styles reuse the supplied Tailwind theme, Inter and Material Symbols. Asset license files are in `frontend/public/fonts/`.
- Run `npm --prefix frontend run typecheck`, `npm --prefix frontend run lint`, `npm --prefix frontend run format:check`, `npm --prefix frontend test` and `npm --prefix frontend run build` to check the UI.
- For browser tests, first stop any running demo processes, and prepare the demo database as above. Run `npm --prefix frontend exec -- playwright install chromium` and then `npm --prefix frontend run test:e2e`. The tests start the local API and console; they perform no real payment and send no real mail. Set `BILLING_SCREENSHOT_DIR` to an absolute folder to capture previews.
- The invoice status tabs filter at the API and use cursor pagination. Where filters or table columns do not fit, swipe sideways or use the edge arrows. An arrow and fade disappear when you reach that edge. On phones, invoice breakdown and linked payment details use stacked cards instead of wide tables. Search, year filter and CSV export operate on the loaded invoices, not the entire ledger. The detail screen displays linked payment records, not a complete record of retries. The desktop sidebar shows other mockup sections as unavailable rather than linking to unfinished screens.

The gateway allows browser calls through a method-and-pattern table in `frontend/server/gateway.ts`; every screen above goes through it, and the public routes (`/auth/confirm-email-change`, `/invitations/preview`, `/invitations/accept`, `/plans` when signed out) are the only ones reachable without a session. Browser POST/PATCH/DELETE requests must send a JSON body, so a delete without one is rejected.

Remaining open items are in the backend review notes (checkout replacement and subscription ordering), not in the console.

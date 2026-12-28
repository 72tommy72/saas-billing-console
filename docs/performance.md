# Performance

## Method

1. `npm run perf:seed -- --big=20000 --tenants=200 --small=50` generates **30,000 rows** each in User, Invoice, Payment and AuditLog, plus 20,000 WebhookEvent rows. One large tenant owns 20,000 rows per table, which is the worst case for a tenant query.
2. `npm run perf:explain <bigCompanyId>` runs `ANALYZE`, then `EXPLAIN (ANALYZE, BUFFERS)` on the SQL that the hot endpoints generate: first page, newest first, `LIMIT 21`.
3. The same run was repeated after dropping the indexes introduced in this release, which reproduces the original schema.

Environment: PostgreSQL 16, local sandbox, warm cache. Absolute numbers vary by machine; the **plan shape** (sequential scan vs index scan) is what matters.

## Results

| Query (endpoint) | Original schema | This release | Plan now |
|---|---|---|---|
| List users (`GET /users`) | 9.07 ms: Seq Scan 20,000 rows + top-N sort | **0.12 ms** | Index Scan Backward `User(companyId, createdAt)` |
| List payments (`GET /payments`) | 8.32 ms: Seq Scan + sort | **0.06 ms** | Index Scan Backward `Payment(companyId, createdAt)` |
| List invoices (`GET /billing/invoices`) | 8.71 ms: Seq Scan + sort | **0.06 ms** | Index Scan Backward `Invoice(companyId, createdAt)` |
| Company audit log (`GET /audit-logs`) | 7.71 ms: Seq Scan + sort | **0.05 ms** | Index Scan Backward `AuditLog(companyId, createdAt)` |
| Failed webhooks (admin console) | 1.73 ms: Seq Scan | **0.10 ms** | Index Scan Backward `WebhookEvent(status, createdAt)` |
| Current subscription / entitlements | 0.05 ms | 0.04 ms | Index Scan `Subscription(companyId, status)` |
| Seat count (`POST /users`, `GET /entitlements`) | 4.9 ms | 5.6 ms | Seq Scan: counts 20,000 of 30,000 rows (see below) |

The page queries are **70–150× faster**, and their cost no longer grows with table size. The original schema had no index on any tenant foreign key.

**The measurement changed a design decision.** The first version of this release indexed `User(companyId)` only, and the planner still chose a sequential scan for the user list, because one tenant held 67% of the table and the query sorts by `createdAt`. Replacing it with `(companyId, createdAt)`, the same shape as the other tenant tables, fixed it: 9.07 ms → 0.12 ms.

**Seat count is left as is.** Counting 20,000 users is inherently proportional to the tenant's size, and it only runs when a user is added or the entitlements screen loads. A counter column would add write contention and consistency risk for no measurable user benefit at this scale.

## Other measures

- **Keyset (cursor) pagination** everywhere, with a hard cap of `limit ≤ 100`. There are no `OFFSET` scans and no unbounded lists; the original `GET /payments` returned every row of every tenant.
- **Explicit `select`** on list endpoints: no password hashes, no webhook payloads in list responses.
- **Stripe calls happen outside DB transactions**, so no row locks are held while waiting on the network.
- **Not added:** Redis/caching, compression and CDN. No endpoint showed a need for them. Revisit Redis for rate limiting when running more than one instance (see [deployment.md](deployment.md#scaling-out)).

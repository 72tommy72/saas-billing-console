/**
 * Prints EXPLAIN (ANALYZE, BUFFERS) for the hot, tenant-scoped queries the API runs.
 * The SQL mirrors what Prisma generates for those endpoints (first page, newest first).
 *   node dist/scripts/perf-explain.js <companyId>
 */
import {
  createScriptPrismaClient,
  loadEnv,
  refuseInProduction,
} from './script-utils';

const QUERIES: { name: string; endpoint: string; sql: string }[] = [
  {
    name: 'List users (page 1)',
    endpoint: 'GET /api/v1/users',
    sql: `SELECT "id","email","name","role","companyId","createdAt","updatedAt" FROM "User"
          WHERE "companyId" = $1 ORDER BY "createdAt" DESC, "id" DESC LIMIT 21`,
  },
  {
    name: 'List payments (page 1)',
    endpoint: 'GET /api/v1/payments',
    sql: `SELECT "id","amount","currency","status","paidAt","createdAt" FROM "Payment"
          WHERE "companyId" = $1 ORDER BY "createdAt" DESC, "id" DESC LIMIT 21`,
  },
  {
    name: 'List invoices (page 1)',
    endpoint: 'GET /api/v1/billing/invoices',
    sql: `SELECT "id","number","status","total","createdAt" FROM "Invoice"
          WHERE "companyId" = $1 ORDER BY "createdAt" DESC, "id" DESC LIMIT 21`,
  },
  {
    name: 'Company audit log (page 1)',
    endpoint: 'GET /api/v1/audit-logs',
    sql: `SELECT "id","action","entityType","createdAt" FROM "AuditLog"
          WHERE "companyId" = $1 ORDER BY "createdAt" DESC, "id" DESC LIMIT 21`,
  },
  {
    name: 'Current subscription / entitlements',
    endpoint: 'GET /api/v1/subscriptions/current, every entitlement check',
    sql: `SELECT "id","status","planId" FROM "Subscription"
          WHERE "companyId" = $1 AND "status" IN ('TRIALING','ACTIVE','PAST_DUE')
          ORDER BY "createdAt" DESC LIMIT 1`,
  },
  {
    name: 'Seat count',
    endpoint: 'POST /api/v1/users (seat limit), GET /api/v1/entitlements',
    sql: `SELECT COUNT(*) FROM "User" WHERE "companyId" = $1`,
  },
];

async function main() {
  loadEnv();
  refuseInProduction('perf-explain');
  const companyId = process.argv[2];
  if (!companyId) {
    console.error('usage: perf-explain <companyId>');
    process.exit(1);
  }
  const prisma = createScriptPrismaClient();
  try {
    await prisma.$executeRawUnsafe('ANALYZE');
    for (const q of QUERIES) {
      const rows = await prisma.$queryRawUnsafe<Record<string, string>[]>(
        `EXPLAIN (ANALYZE, BUFFERS, COSTS OFF) ${q.sql}`,
        companyId,
      );
      console.log(
        `\n### ${q.name}\n_${q.endpoint}_\n\n\`\`\`\n${rows.map((r) => Object.values(r)[0]).join('\n')}\n\`\`\``,
      );
    }
    const failed = await prisma.$queryRawUnsafe<Record<string, string>[]>(
      `EXPLAIN (ANALYZE, BUFFERS, COSTS OFF) SELECT "id","type","status" FROM "WebhookEvent"
       WHERE "status" = 'FAILED' ORDER BY "createdAt" DESC, "id" DESC LIMIT 21`,
    );
    console.log(
      `\n### Failed webhook events (admin console)\n_GET /api/v1/admin/webhook-events?status=failed_\n\n\`\`\`\n${failed.map((r) => Object.values(r)[0]).join('\n')}\n\`\`\``,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

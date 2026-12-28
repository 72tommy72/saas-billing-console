/**
 * Generates a realistic data volume for query profiling (never in production):
 * one large tenant plus many small ones.
 *   node dist/scripts/perf-seed.js [--big=20000] [--tenants=200] [--small=50]
 */
import {
  AuditActorType,
  BillingInterval,
  InvoiceStatus,
  PaymentStatus,
  SubscriptionStatus,
  WebhookEventStatus,
} from '@prisma/client';
import { randomUUID } from 'node:crypto';
import {
  createScriptPrismaClient,
  loadEnv,
  refuseInProduction,
} from './script-utils';

const arg = (name: string, fallback: number) => {
  const found = process.argv.find((a) => a.startsWith(`--${name}=`));
  return found ? Number(found.split('=')[1]) : fallback;
};

const PASSWORD_PLACEHOLDER =
  '$2b$10$perfseedperfseedperfseedperfseedperfseedperfseedperfse';

async function main() {
  loadEnv();
  refuseInProduction('perf-seed');
  const big = arg('big', 20_000);
  const tenants = arg('tenants', 200);
  const small = arg('small', 50);
  const prisma = createScriptPrismaClient();
  const started = Date.now();

  try {
    const plan = await prisma.plan.create({
      data: {
        name: `Perf plan ${randomUUID().slice(0, 8)}`,
        unitAmount: 2900,
        currency: 'usd',
        interval: BillingInterval.MONTH,
        features: { maxUsers: 1_000_000 },
      },
    });

    const companies = [
      { rows: big, label: 'big' },
      ...Array.from({ length: tenants }, () => ({
        rows: small,
        label: 'small',
      })),
    ];
    let bigCompanyId = '';
    for (const [index, spec] of companies.entries()) {
      const company = await prisma.company.create({
        data: {
          name: `Perf ${spec.label} ${index}`,
          email: `perf-${randomUUID()}@example.test`,
        },
      });
      if (spec.label === 'big') bigCompanyId = company.id;
      const base = Date.now() - spec.rows * 60_000;
      const at = (i: number) => new Date(base + i * 60_000);

      const sub = await prisma.subscription.create({
        data: {
          companyId: company.id,
          planId: plan.id,
          stripeCustomerId: `cus_perf_${company.id}`,
          stripeSubscriptionId: `sub_perf_${company.id}`,
          status: SubscriptionStatus.ACTIVE,
          unitAmount: 2900,
          currency: 'usd',
          interval: BillingInterval.MONTH,
        },
      });

      for (let offset = 0; offset < spec.rows; offset += 5_000) {
        const n = Math.min(5_000, spec.rows - offset);
        const idx = Array.from({ length: n }, (_, k) => offset + k);
        const invoiceIds = idx.map(() => randomUUID());
        await prisma.user.createMany({
          data: idx.map((i) => ({
            email: `u${i}-${company.id}@example.test`,
            password: PASSWORD_PLACEHOLDER,
            companyId: company.id,
            createdAt: at(i),
          })),
        });
        await prisma.invoice.createMany({
          data: idx.map((i, k) => ({
            id: invoiceIds[k],
            companyId: company.id,
            subscriptionId: sub.id,
            stripeInvoiceId: `in_perf_${company.id}_${i}`,
            status: InvoiceStatus.PAID,
            currency: 'usd',
            subtotal: 2900,
            total: 2900,
            amountDue: 2900,
            amountPaid: 2900,
            amountRemaining: 0,
            createdAt: at(i),
          })),
        });
        await prisma.payment.createMany({
          data: idx.map((i, k) => ({
            companyId: company.id,
            invoiceId: invoiceIds[k],
            stripePaymentId: `pi_perf_${company.id}_${i}`,
            amount: 2900,
            currency: 'usd',
            status: PaymentStatus.SUCCEEDED,
            createdAt: at(i),
          })),
        });
        await prisma.auditLog.createMany({
          data: idx.map((i) => ({
            companyId: company.id,
            actorType: AuditActorType.SYSTEM,
            action: 'perf.seed',
            entityType: 'Perf',
            createdAt: at(i),
          })),
        });
      }
      if (index % 50 === 0)
        console.log(`seeded ${index + 1}/${companies.length} companies`);
    }

    await prisma.webhookEvent.createMany({
      data: Array.from({ length: 20_000 }, (_, i) => ({
        stripeEventId: `evt_perf_${randomUUID()}`,
        type: 'invoice.paid',
        status:
          i % 500 === 0
            ? WebhookEventStatus.FAILED
            : WebhookEventStatus.PROCESSED,
        payload: {},
        eventCreatedAt: new Date(),
      })),
    });

    console.log(
      `done in ${Math.round((Date.now() - started) / 1000)}s; big tenant id: ${bigCompanyId}`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

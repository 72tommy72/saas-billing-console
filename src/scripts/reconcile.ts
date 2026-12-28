/**
 * Runs Stripe reconciliation outside HTTP, e.g. from a nightly cron / scheduled job:
 *   node dist/scripts/reconcile.js [--max=10000]
 * Exits with code 1 when the run reports errors, so schedulers can alert on it.
 */
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { ReconciliationService } from '../modules/admin/reconciliation.service';
import { loadEnv } from './script-utils';

async function main() {
  loadEnv();
  const maxArg = process.argv.find((a) => a.startsWith('--max='));
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn', 'log'],
  });
  try {
    const report = await app.get(ReconciliationService).run({
      maxSubscriptions: maxArg ? Number(maxArg.split('=')[1]) : undefined,
    });
    console.log(JSON.stringify(report, null, 2));
    process.exitCode = report.errors.length ? 1 : 0;
  } finally {
    await app.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

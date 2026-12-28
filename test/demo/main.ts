import { Controller, Get, Module, Param, Post, Res } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { Role } from '@prisma/client';
import type { Response } from 'express';
import type { AuthUser } from '../../src/common/app-request';
import { CurrentUser } from '../../src/common/decorators/current-user.decorator';
import { RequireRole } from '../../src/common/decorators/require-role.decorator';
import { BillingService } from '../../src/modules/billing/billing.service';
import { BillingModule } from '../../src/modules/billing/billing.module';
import { StripeService } from '../../src/modules/stripe/stripe.service';
import { WebhookService } from '../../src/modules/webhook/webhook.service';
import { PrismaService } from '../../src/prisma/prisma.service';
import { configureApp } from '../../src/app.setup';
import { demoEnvironment } from './environment';
import { seedDemo } from './seed';
import { DemoStripe } from './simulator';

function simulatedPdf(lines: string[]) {
  const escape = (s: string) =>
    s.replace(/[^\x20-\x7E]/g, '?').replace(/[()\\]/g, '\\$&');
  const stream = `BT /F1 14 Tf 50 770 Td 24 TL ${lines.map((line) => `(${escape(line)}) Tj T*`).join(' ')} ET`;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`,
  ];
  let data = '%PDF-1.4\n';
  const offsets = [0];
  for (const [i, obj] of objects.entries()) {
    offsets.push(Buffer.byteLength(data));
    data += `${i + 1} 0 obj\n${obj}\nendobj\n`;
  }
  const start = Buffer.byteLength(data);
  data += `xref\n0 ${offsets.length}\n0000000000 65535 f \n${offsets
    .slice(1)
    .map((x) => `${String(x).padStart(10, '0')} 00000 n `)
    .join(
      '\n',
    )}\ntrailer\n<< /Root 1 0 R /Size ${offsets.length} >>\nstartxref\n${start}\n%%EOF\n`;
  return Buffer.from(data);
}

@RequireRole(Role.ADMIN)
@Controller('demo')
class DemoController {
  constructor(
    private readonly stripe: StripeService,
    private readonly billing: BillingService,
  ) {}
  @Post('complete/:id')
  complete(@Param('id') id: string, @CurrentUser() actor: AuthUser) {
    return (this.stripe as DemoStripe).complete(id, actor.companyId);
  }
  @Get('invoice/:id.pdf')
  async invoice(
    @Param('id') id: string,
    @CurrentUser() actor: AuthUser,
    @Res() res: Response,
  ) {
    const invoice = await this.billing.getInvoice(actor, id);
    const currency = invoice.currency.toUpperCase();
    const money = (v: number) =>
      new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(
        v / 100,
      );
    res
      .set({
        'Content-Type': 'application/pdf',
        'Content-Disposition': 'attachment; filename="simulated-invoice.pdf"',
        'Cache-Control': 'no-store',
      })
      .send(
        simulatedPdf([
          'Billing Console / Simulated invoice',
          'Local simulator. No money was charged.',
          `Invoice: ${invoice.number ?? invoice.id}`,
          `Status: ${invoice.status}`,
          `Total: ${money(invoice.total)}`,
          `Amount paid: ${money(invoice.amountPaid)}`,
          ...invoice.lines.map(
            (line) =>
              `${line.description ?? 'Line item'}: ${money(line.amount)}`,
          ),
        ]),
      );
  }
}

async function main() {
  const env = demoEnvironment();
  Object.assign(process.env, env);
  const { AppModule } = await import('../../src/app.module');
  @Module({
    imports: [AppModule, BillingModule],
    controllers: [DemoController],
  })
  class DemoModule {}
  const stripe = new DemoStripe(env.STRIPE_WEBHOOK_SECRET);
  const context = await Test.createTestingModule({ imports: [DemoModule] })
    .overrideProvider(StripeService)
    .useValue(stripe)
    .compile();
  const app = context.createNestApplication<NestExpressApplication>({
    rawBody: true,
  });
  configureApp(app);
  await app.init();
  const prisma = app.get(PrismaService);
  stripe.connect(prisma, app.get(WebhookService));
  await seedDemo(prisma, stripe);
  await stripe.hydrate();
  await app.listen(3099, '127.0.0.1');
  console.log('Simulation API ready (Stripe network disabled).');
}
void main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});

import {
  BillingInterval,
  InvitationStatus,
  InvoiceStatus,
  PaymentStatus,
  Role,
  SubscriptionStatus,
} from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { sha256 } from '../../src/common/crypto';
import { SecretBox } from '../../src/common/secret-box';
import type { PrismaService } from '../../src/prisma/prisma.service';
import { invoicePayment, unix } from '../utils/stripe-fixtures';
import type { DemoStripe } from './simulator';

/**
 * Token used by the accept-invitation demo link. A real invitation token is only ever
 * emailed; the simulator pins one so the screen can be opened without a mailbox.
 */
export const demoInvitationToken = 'demo-invitation-token-acme-newhire-0001';
export const demoInviteeEmail = 'newhire@acme.example';
/** Platform operator for the console screens; its TOTP secret is fixed for tests. */
export const demoSuperAdminEmail = 'ops@platform.example';
export const demoSuperAdminPassword = 'LocalPlatform482!';
export const demoSuperAdminSecret = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP';

export const demoEmail = 'sara@acme.example';
export const demoPassword = 'LocalDemo482!';
export async function seedDemo(prisma: PrismaService, stripe: DemoStripe) {
  // A Paymob merchant account charges in EGP, so the demo prices its plans in the
  // currency the configured provider can actually take.
  const paymob = process.env.PAYMENT_PROVIDER === 'paymob';
  const currency = paymob ? 'egp' : 'usd';
  const egpPrices: Record<number, number> = {
    900: 49900,
    2900: 149900,
    9900: 399900,
  };
  const specs = [
    {
      name: 'Starter',
      description: 'For small teams starting with recurring billing.',
      jobs: 3,
      unitAmount: 900,
    },
    {
      name: 'Pro',
      description: 'For growing teams that need audit logs and more seats.',
      jobs: 10,
      unitAmount: 2900,
    },
    {
      name: 'Business',
      description: 'For larger workspaces that need more room for their team.',
      jobs: 50,
      unitAmount: 9900,
    },
  ];
  for (const { name, description, jobs, unitAmount } of specs) {
    for (const interval of [BillingInterval.MONTH, BillingInterval.YEAR]) {
      const annual = interval === BillingInterval.YEAR;
      const key = `${name.toLowerCase()}_${interval.toLowerCase()}`;
      await prisma.plan.upsert({
        where: { name: annual ? `${name} Annual` : name },
        update: {},
        create: {
          name: annual ? `${name} Annual` : name,
          description,
          unitAmount: annual
            ? Math.round((paymob ? egpPrices[unitAmount] : unitAmount) * 12 * 0.8)
            : paymob
              ? egpPrices[unitAmount]
              : unitAmount,
          interval,
          currency,
          features: { maxUsers: jobs, auditLog: jobs > 3 },
          stripePriceId: `price_demo_${key}`,
          stripeProductId: `prod_demo_${key}`,
        },
      });
    }
  }
  if (await prisma.user.findUnique({ where: { email: demoEmail } })) {
    await ensureConsoleDemoData(prisma, stripe);
    return;
  }
  const password = await bcrypt.hash(demoPassword, 10);
  const plan = await prisma.plan.findUniqueOrThrow({ where: { name: 'Pro' } });
  const now = new Date();
  const end = new Date(now.getTime() + 16 * 86_400_000);
  const start = new Date(end.getTime() - 30 * 86_400_000);
  const company = await prisma.company.create({
    data: {
      name: 'Acme Inc.',
      email: 'billing@acme.example',
      // Paymob needs a phone number on every payment; the demo profile carries one.
      phone: '+201234567890',
      address: '12 Corniche El Nil, Cairo',
      stripeCustomerId: 'cus_demo_acme',
      users: {
        create: [
          {
            email: demoEmail,
            name: 'Sara Ahmed',
            password,
            role: Role.ADMIN,
            emailVerifiedAt: now,
          },
          ...Array.from({ length: 6 }, (_, i) => ({
            email: `member${i + 1}@acme.example`,
            name: `Demo Member ${i + 1}`,
            password,
            role: Role.USER,
            emailVerifiedAt: now,
          })),
        ],
      },
    },
  });
  const sub = await prisma.subscription.create({
    data: {
      companyId: company.id,
      planId: plan.id,
      status: SubscriptionStatus.ACTIVE,
      stripeSubscriptionId: 'sub_demo_acme',
      stripeCustomerId: 'cus_demo_acme',
      stripePriceId: plan.stripePriceId,
      currency: plan.currency,
      unitAmount: plan.unitAmount,
      interval: BillingInterval.MONTH,
      currentPeriodStart: start,
      currentPeriodEnd: end,
      startedAt: new Date(start.getTime() - 240 * 86_400_000),
      cancelAtPeriodEnd: true,
    },
  });
  // Seed real rows through the same invoice/payment event handlers used during checkout.
  for (let i = 8; i >= 0; i--) {
    const current = new Date(start.getTime() - i * 30 * 86_400_000);
    const next = new Date(current.getTime() + 30 * 86_400_000);
    const invoice = stripe.makeInvoice({
      id: `in_demo_acme_${i}`,
      customer: 'cus_demo_acme',
      subscription: sub.stripeSubscriptionId,
      number: `ACME-${String(12 - i).padStart(4, '0')}`,
      total: plan.unitAmount,
      description: 'Pro plan',
      from: current,
      to: next,
      open: i === 0,
    });
    await stripe.send(i === 0 ? 'invoice.finalized' : 'invoice.paid', invoice);
    if (i !== 0) {
      const payment = invoicePayment({
        invoice: invoice.id!,
        paymentIntent: `pi_demo_acme_${i}`,
        amountPaid: plan.unitAmount,
      });
      payment.status_transitions.paid_at = unix(current);
      await stripe.send('invoice_payment.paid', payment);
    }
    await prisma.invoice.update({
      where: { stripeInvoiceId: invoice.id! },
      data: { createdAt: current },
    });
  }
  await ensureConsoleDemoData(prisma, stripe);
}

/**
 * Data the team, payments, audit and platform console screens need: a filled company
 * profile, invitations in every state, a few extra tenants and one failed webhook.
 * Idempotent: each block checks for its own rows first.
 */
async function ensureConsoleDemoData(
  prisma: PrismaService,
  stripe: DemoStripe,
) {
  const company = await prisma.company.findUniqueOrThrow({
    where: { email: 'billing@acme.example' },
  });
  const sara = await prisma.user.findUniqueOrThrow({
    where: { email: demoEmail },
  });
  if (!company.phone) {
    await prisma.company.update({
      where: { id: company.id },
      data: {
        phone: '+1 (555) 019-2834',
        address:
          '100 Tech Boulevard, Suite 400\nSan Francisco, CA 94107\nUnited States',
      },
    });
  }

  // Payment states a billing console has to show: one attempt pending, one declined
  // and two refunds (full and partial), so no screen can imply every payment worked.
  const proPlan = await prisma.plan.findUniqueOrThrow({ where: { name: 'Pro' } });
  const openInvoice = await prisma.invoice.findFirst({
    where: { companyId: company.id, status: InvoiceStatus.OPEN },
  });
  const refundedInvoice = await prisma.invoice.findFirst({
    where: { companyId: company.id, number: 'ACME-0010' },
  });
  const partialInvoice = await prisma.invoice.findFirst({
    where: { companyId: company.id, number: 'ACME-0009' },
  });
  const states = [
    {
      stripePaymentId: 'pi_demo_acme_pending',
      status: PaymentStatus.PENDING,
      amountRefunded: 0,
      failureMessage: null,
      paidAt: null,
      invoiceId: openInvoice?.id ?? null,
      at: new Date(Date.now() - 2 * 3_600_000),
    },
    {
      stripePaymentId: 'pi_demo_acme_declined',
      status: PaymentStatus.FAILED,
      amountRefunded: 0,
      failureMessage: 'Card declined by the issuer (insufficient funds)',
      paidAt: null,
      invoiceId: openInvoice?.id ?? null,
      at: new Date(Date.now() - 26 * 3_600_000),
    },
    {
      stripePaymentId: 'pi_demo_acme_refunded',
      status: PaymentStatus.REFUNDED,
      amountRefunded: proPlan.unitAmount,
      failureMessage: null,
      paidAt: new Date(Date.now() - 75 * 86_400_000),
      invoiceId: refundedInvoice?.id ?? null,
      at: new Date(Date.now() - 75 * 86_400_000),
    },
    {
      stripePaymentId: 'pi_demo_acme_partial',
      status: PaymentStatus.PARTIALLY_REFUNDED,
      amountRefunded: 900,
      failureMessage: null,
      paidAt: new Date(Date.now() - 106 * 86_400_000),
      invoiceId: partialInvoice?.id ?? null,
      at: new Date(Date.now() - 106 * 86_400_000),
    },
  ];
  for (const state of states) {
    const exists = await prisma.payment.findUnique({
      where: { stripePaymentId: state.stripePaymentId },
    });
    if (exists) continue;
    await prisma.payment.create({
      data: {
        stripePaymentId: state.stripePaymentId,
        companyId: company.id,
        invoiceId: state.invoiceId,
        amount: proPlan.unitAmount,
        amountRefunded: state.amountRefunded,
        currency: proPlan.currency,
        status: state.status,
        failureMessage: state.failureMessage,
        paidAt: state.paidAt,
        createdAt: state.at,
      },
    });
  }

  const accepted = await prisma.invitation.findFirst({
    where: { companyId: company.id, email: 'omar@acme.example' },
  });
  if (!accepted) {
    const memberPassword = await bcrypt.hash(demoPassword, 10);
    const member = await prisma.user.create({
      data: {
        companyId: company.id,
        email: 'omar@acme.example',
        name: 'Omar Khaled',
        password: memberPassword,
        role: Role.USER,
        emailVerifiedAt: new Date(),
      },
    });
    await prisma.invitation.create({
      data: {
        companyId: company.id,
        email: member.email,
        name: member.name,
        role: Role.USER,
        status: InvitationStatus.ACCEPTED,
        tokenHash: sha256(`${demoInvitationToken}-accepted`),
        expiresAt: new Date(Date.now() - 20 * 86_400_000),
        acceptedAt: new Date(Date.now() - 21 * 86_400_000),
        invitedById: sara.id,
      },
    });
    await prisma.auditLog.create({
      data: {
        companyId: company.id,
        actorUserId: sara.id,
        actorType: 'USER',
        action: 'invitation.accepted',
        entityType: 'Invitation',
        entityId: member.id,
        metadata: { email: member.email },
      },
    });
  }

  const pending = await prisma.invitation.findFirst({
    where: { companyId: company.id, email: demoInviteeEmail },
  });
  if (!pending) {
    await prisma.invitation.createMany({
      data: [
        {
          companyId: company.id,
          email: demoInviteeEmail,
          name: 'Layla Hassan',
          role: Role.ADMIN,
          status: InvitationStatus.PENDING,
          tokenHash: sha256(demoInvitationToken),
          expiresAt: new Date(Date.now() + 5 * 86_400_000),
          invitedById: sara.id,
        },
        {
          companyId: company.id,
          email: 'maya.lin@acme.example',
          name: 'Maya Lin',
          role: Role.USER,
          status: InvitationStatus.PENDING,
          tokenHash: sha256(`${demoInvitationToken}-expired`),
          expiresAt: new Date(Date.now() - 10 * 86_400_000),
          invitedById: sara.id,
        },
        {
          companyId: company.id,
          email: 'contractor@acme.example',
          name: 'Sam Rivera',
          role: Role.USER,
          status: InvitationStatus.REVOKED,
          tokenHash: sha256(`${demoInvitationToken}-revoked`),
          expiresAt: new Date(Date.now() + 3 * 86_400_000),
          invitedById: sara.id,
        },
      ],
    });
    for (const [email, action] of [
      [demoInviteeEmail, 'invitation.created'],
      ['maya.lin@acme.example', 'invitation.created'],
      ['contractor@acme.example', 'invitation.revoked'],
    ] as const) {
      await prisma.auditLog.create({
        data: {
          companyId: company.id,
          actorUserId: sara.id,
          actorType: 'USER',
          action,
          entityType: 'Invitation',
          metadata: { email },
        },
      });
    }
  }

  const tenants = [
    {
      name: 'Globex Ltd',
      email: 'billing@globex.example',
      plan: 'Business',
      status: SubscriptionStatus.ACTIVE,
      seats: 3,
    },
    {
      name: 'Initech LLC',
      email: 'billing@initech.example',
      plan: 'Pro',
      status: SubscriptionStatus.PAST_DUE,
      seats: 2,
    },
  ];
  const tenantPassword = await bcrypt.hash(demoPassword, 10);
  for (const tenant of tenants) {
    const existing = await prisma.company.findUnique({
      where: { email: tenant.email },
    });
    if (existing) continue;
    const plan = await prisma.plan.findFirstOrThrow({
      where: { name: tenant.plan },
    });
    const created = await prisma.company.create({
      data: {
        name: tenant.name,
        email: tenant.email,
        stripeCustomerId: `cus_demo_${tenant.name.split(' ')[0].toLowerCase()}`,
        users: {
          create: Array.from({ length: tenant.seats }, (_, index) => ({
            email: `owner${index + 1}@${tenant.email.split('@')[1]}`,
            name: `${tenant.name.split(' ')[0]} Member ${index + 1}`,
            password: tenantPassword,
            role: index === 0 ? Role.ADMIN : Role.USER,
            emailVerifiedAt: new Date(),
          })),
        },
      },
    });
    const start = new Date(Date.now() - 12 * 86_400_000);
    const end = new Date(start.getTime() + 30 * 86_400_000);
    await prisma.subscription.create({
      data: {
        companyId: created.id,
        planId: plan.id,
        status: tenant.status,
        stripeSubscriptionId: `sub_demo_${created.id.replaceAll('-', '')}`,
        stripeCustomerId: created.stripeCustomerId ?? '',
        stripePriceId: plan.stripePriceId,
        currency: plan.currency,
        unitAmount: plan.unitAmount,
        interval: plan.interval,
        currentPeriodStart: start,
        currentPeriodEnd: end,
        startedAt: start,
      },
    });
  }
  const deactivated = await prisma.company.findUnique({
    where: { email: 'billing@stark.example' },
  });
  if (!deactivated) {
    await prisma.company.create({
      data: {
        name: 'Stark Industries',
        email: 'billing@stark.example',
        deletedAt: new Date(Date.now() - 30 * 86_400_000),
        users: {
          create: [
            {
              email: 'billing@stark.example',
              name: 'Stark Billing',
              password: tenantPassword,
              role: Role.ADMIN,
              emailVerifiedAt: new Date(),
            },
          ],
        },
      },
    });
  }

  const operator = await prisma.user.findUnique({
    where: { email: demoSuperAdminEmail },
  });
  const mfaBox = new SecretBox(
    process.env.MFA_ENCRYPTION_KEY ?? '',
    'mfa-totp-secret',
  );
  if (operator) {
    // The demo MFA key is regenerated on every start, so re-seal the pinned secret.
    await prisma.user.update({
      where: { id: operator.id },
      data: {
        mfaSecret: mfaBox.seal(demoSuperAdminSecret),
        mfaEnabledAt: new Date(),
      },
    });
  } else {
    const platform = await prisma.company.create({
      data: { name: 'Platform Operations', email: demoSuperAdminEmail },
    });
    await prisma.user.create({
      data: {
        companyId: platform.id,
        email: demoSuperAdminEmail,
        name: 'Platform Operator',
        password: await bcrypt.hash(demoSuperAdminPassword, 10),
        role: Role.SUPER_ADMIN,
        emailVerifiedAt: new Date(),
        mfaSecret: mfaBox.seal(demoSuperAdminSecret),
        mfaEnabledAt: new Date(),
      },
    });
    await prisma.auditLog.create({
      data: {
        companyId: platform.id,
        actorType: 'SYSTEM',
        action: 'seed.super_admin_created',
        entityType: 'User',
        metadata: { email: demoSuperAdminEmail, mfa: 'enrolled' },
      },
    });
  }

  const failed = await prisma.webhookEvent.findFirst({
    where: { status: 'FAILED' },
  });
  if (!failed) {
    try {
      await stripe.send('customer.subscription.updated', {
        id: 'sub_demo_unknown_tenant',
        object: 'subscription',
        customer: 'cus_demo_missing_tenant',
        status: 'past_due',
        items: { data: [] },
        metadata: {},
      });
    } catch {
      // The failure is the point: the row is stored as FAILED with its error.
    }
  }
}

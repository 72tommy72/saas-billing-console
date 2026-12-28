import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  AuditActorType,
  BillingInterval,
  InvoiceStatus,
  PaymentStatus,
  Plan,
  SubscriptionStatus,
} from '@prisma/client';
import { ConfigService } from '@nestjs/config';
import type { AuthUser } from '../../common/app-request';
import { CHECKOUT_BLOCKING_STATUSES } from '../../common/constants';
import type { EnvVars } from '../../config/env.validation';
import type { Db } from '../../prisma/prisma.service';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { PaymobClient } from './paymob.client';
import { PaymobSettings } from './paymob.settings';

/** Everything a callback needs to find its company and plan again. */
export interface PaymobReference {
  companyId: string;
  planId: string;
  userId: string;
}

const REFERENCE_PREFIX = 'sbp1.';

/** The controller sits behind the app's global `api` prefix and URI versioning. */
export const PAYMOB_WEBHOOK_PATH = '/api/v1/webhooks/paymob';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Encodes the correlation id we hand Paymob as `special_reference`. It is signed
 * implicitly by Paymob's own callback HMAC, so a tampered value cannot reach the
 * applier, and it keeps the checkout stateless: no row has to be written before the
 * customer leaves for the hosted page.
 */
export function encodeReference(reference: PaymobReference): string {
  return (
    REFERENCE_PREFIX +
    Buffer.from(
      JSON.stringify([reference.companyId, reference.planId, reference.userId]),
      'utf8',
    ).toString('base64url')
  );
}

export function decodeReference(value: unknown): PaymobReference | null {
  if (typeof value !== 'string' || !value.startsWith(REFERENCE_PREFIX))
    return null;
  try {
    const parsed: unknown = JSON.parse(
      Buffer.from(value.slice(REFERENCE_PREFIX.length), 'base64url').toString(
        'utf8',
      ),
    );
    if (!Array.isArray(parsed) || parsed.length !== 3) return null;
    const [companyId, planId, userId] = parsed.map(String);
    if (![companyId, planId, userId].every((part) => UUID.test(part)))
      return null;
    return { companyId, planId, userId };
  } catch {
    return null;
  }
}

/** Provider ids are prefixed so a row's origin is obvious in the database. */
export const paymobSubscriptionId = (reference: string) =>
  `paymob:sub:${reference}`;
const paymobInvoiceId = (reference: string) => `paymob:inv:${reference}`;
const paymobPaymentId = (transactionId: unknown) =>
  `paymob:txn:${String(transactionId)}`;

export interface PaymobCheckoutStart {
  provider: 'paymob';
  /** Our correlation id, not a Paymob id: the success screen polls with it. */
  sessionId: string;
  url: string;
}

export interface PaymobCheckoutStatus {
  checkoutStatus: 'open' | 'complete';
  providerSubscriptionId: string | null;
  subscriptionStatus: SubscriptionStatus | null;
}

export interface PaymobApplyResult {
  outcome: 'activated' | 'ignored';
  notes: string;
}

/**
 * Paymob drives the first card payment of a subscription: the intention is created
 * here, the customer pays on Paymob's hosted page, and the HMAC-verified callback
 * activates the subscription and records the paid invoice. Renewals, plan changes,
 * proration and refunds are not part of this integration.
 */
@Injectable()
export class PaymobCheckoutService {
  private readonly logger = new Logger(PaymobCheckoutService.name);

  private readonly frontendUrl: string;
  private readonly apiPublicUrl: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: PaymobSettings,
    private readonly client: PaymobClient,
    private readonly audit: AuditService,
    config: ConfigService<EnvVars, true>,
  ) {
    this.frontendUrl = config
      .get('FRONTEND_URL', { infer: true })
      .replace(/\/+$/, '');
    // Only required in Paymob mode; empty elsewhere.
    this.apiPublicUrl = (
      config.get('API_PUBLIC_URL', { infer: true }) ?? ''
    ).replace(/\/+$/, '');
  }

  async start(actor: AuthUser, plan: Plan): Promise<PaymobCheckoutStart> {
    if (!this.settings.configured) {
      throw new ServiceUnavailableException({
        code: 'PAYMENT_PROVIDER_NOT_CONFIGURED',
        message:
          'Paymob is the configured provider but its keys are missing. Set PAYMOB_SECRET_KEY, PAYMOB_PUBLIC_KEY, PAYMOB_HMAC_SECRET and PAYMOB_INTEGRATION_IDS.',
      });
    }
    const currency = plan.currency.toLowerCase();
    if (this.settings.currency && this.settings.currency !== currency) {
      throw new ConflictException({
        code: 'PLAN_CURRENCY_NOT_SUPPORTED',
        message: `This Paymob account charges in ${this.settings.currency.toUpperCase()}, but the plan is priced in ${currency.toUpperCase()}. Re-price the plan in ${this.settings.currency.toUpperCase()} or set PAYMOB_CURRENCY to match.`,
      });
    }

    const blocking = await this.prisma.subscription.findFirst({
      where: {
        companyId: actor.companyId,
        status: { in: CHECKOUT_BLOCKING_STATUSES },
      },
      select: { id: true, status: true },
    });
    if (blocking) {
      throw new ConflictException({
        code: 'SUBSCRIPTION_ALREADY_ACTIVE',
        message: 'The company already has a subscription; change plan instead',
        details: { subscriptionId: blocking.id, status: blocking.status },
      });
    }

    const company = await this.prisma.company.findUniqueOrThrow({
      where: { id: actor.companyId },
      select: { id: true, name: true, email: true, phone: true, address: true },
    });
    if (!company.phone) {
      // Paymob requires a phone number on every intention; guessing one would put a
      // stranger's number on a payment record.
      throw new ConflictException({
        code: 'COMPANY_PHONE_REQUIRED',
        message:
          'Add a phone number to the company profile before paying with Paymob',
      });
    }

    const reference = encodeReference({
      companyId: actor.companyId,
      planId: plan.id,
      userId: actor.id,
    });
    const intention = await this.client.createIntention({
      amount: plan.unitAmount,
      currency: currency.toUpperCase(),
      items: [
        {
          name: plan.name,
          amount: plan.unitAmount,
          description: plan.description ?? undefined,
          quantity: 1,
        },
      ],
      billingData: billingDataFor(company),
      specialReference: reference,
      notificationUrl: `${this.apiPublicUrl}${PAYMOB_WEBHOOK_PATH}`,
      // Paymob appends its own parameters; our session id is the correlation id.
      redirectionUrl: `${this.frontendUrl}/billing/success?session_id=${encodeURIComponent(reference)}`,
      extras: { provider: 'paymob', companyId: actor.companyId },
    });

    await this.audit.record({
      companyId: actor.companyId,
      actorUserId: actor.id,
      actorType: AuditActorType.USER,
      action: 'billing.checkout_started',
      entityType: 'Plan',
      entityId: plan.id,
      metadata: {
        provider: 'paymob',
        intentionId: intention.id,
        mode: this.settings.mode,
      },
    });

    return {
      provider: 'paymob',
      sessionId: reference,
      url: this.client.checkoutUrl(intention.clientSecret),
    };
  }

  async status(
    actor: AuthUser,
    reference: string,
  ): Promise<PaymobCheckoutStatus> {
    const decoded = decodeReference(reference);
    if (!decoded || decoded.companyId !== actor.companyId) {
      throw new NotFoundException({
        code: 'CHECKOUT_NOT_FOUND',
        message: 'Checkout not found',
      });
    }
    const subscriptionId = paymobSubscriptionId(reference);
    const subscription = await this.prisma.subscription.findUnique({
      where: { stripeSubscriptionId: subscriptionId },
      select: { status: true },
    });
    return {
      checkoutStatus: subscription ? 'complete' : 'open',
      providerSubscriptionId: subscription ? subscriptionId : null,
      subscriptionStatus: subscription?.status ?? null,
    };
  }

  /**
   * Applies a verified successful transaction. Runs inside the webhook's transaction
   * together with the event row, so a duplicate delivery cannot create a second
   * subscription: the unique subscription id is the second guard behind the event
   * claim.
   */
  async apply(
    tx: Db,
    transaction: Record<string, unknown>,
    reference: PaymobReference,
  ): Promise<PaymobApplyResult> {
    const plan = await tx.plan.findUnique({ where: { id: reference.planId } });
    if (!plan) return { outcome: 'ignored', notes: 'plan no longer exists' };

    const amount = Number(transaction.amount_cents);
    const rawCurrency = transaction.currency;
    const currency = (
      typeof rawCurrency === 'string' ? rawCurrency : ''
    ).toLowerCase();
    if (amount !== plan.unitAmount || currency !== plan.currency) {
      return {
        outcome: 'ignored',
        notes: `amount or currency does not match the plan (paid ${amount} ${currency}, expected ${plan.unitAmount} ${plan.currency})`,
      };
    }

    const referenceValue = encodeReference(reference);
    const subscriptionId = paymobSubscriptionId(referenceValue);
    const existing = await tx.subscription.findUnique({
      where: { stripeSubscriptionId: subscriptionId },
      select: { id: true },
    });
    if (existing) {
      return { outcome: 'ignored', notes: 'checkout already applied' };
    }

    const live = await tx.subscription.findFirst({
      where: {
        companyId: reference.companyId,
        status: { in: CHECKOUT_BLOCKING_STATUSES },
      },
      select: { id: true },
    });
    if (live) {
      // Paying twice is possible if two tabs were open. The payment is real, so it is
      // recorded and flagged for an operator instead of being silently dropped.
      this.logger.warn({
        msg: 'paymob payment arrived for a company that already subscribes',
        companyId: reference.companyId,
        subscriptionId: live.id,
        transactionId: transaction.id,
      });
      return {
        outcome: 'ignored',
        notes: 'company already has a live subscription; payment not applied',
      };
    }

    const now = new Date();
    const periodEnd = addInterval(now, plan.interval);
    const subscription = await tx.subscription.create({
      data: {
        companyId: reference.companyId,
        planId: plan.id,
        // The columns are named for Stripe, the original provider; the prefix says
        // which provider actually owns the id.
        stripeCustomerId: `paymob:customer:${reference.companyId}`,
        stripeSubscriptionId: subscriptionId,
        stripePriceId: plan.stripePriceId,
        unitAmount: plan.unitAmount,
        currency: plan.currency,
        interval: plan.interval,
        status: SubscriptionStatus.ACTIVE,
        currentPeriodStart: now,
        currentPeriodEnd: periodEnd,
        startedAt: now,
        lastEventAt: transactionCreatedAt(transaction),
      },
    });

    const invoice = await tx.invoice.create({
      data: {
        companyId: reference.companyId,
        subscriptionId: subscription.id,
        stripeInvoiceId: paymobInvoiceId(referenceValue),
        stripeSubscriptionId: subscriptionId,
        number: await nextInvoiceNumber(tx, reference.companyId),
        status: InvoiceStatus.PAID,
        currency: plan.currency,
        subtotal: plan.unitAmount,
        total: plan.unitAmount,
        amountDue: 0,
        amountPaid: plan.unitAmount,
        amountRemaining: 0,
        periodStart: now,
        periodEnd,
        paidAt: now,
        attemptCount: 1,
        lastEventAt: transactionCreatedAt(transaction),
        lines: {
          create: [
            {
              stripeLineItemId: `paymob:line:${referenceValue}`,
              description: `${plan.name} plan, first period`,
              amount: plan.unitAmount,
              currency: plan.currency,
              quantity: 1,
              stripePriceId: plan.stripePriceId,
              periodStart: now,
              periodEnd,
            },
          ],
        },
      },
    });

    await tx.payment.create({
      data: {
        stripePaymentId: paymobPaymentId(transaction.id),
        companyId: reference.companyId,
        invoiceId: invoice.id,
        amount: plan.unitAmount,
        currency: plan.currency,
        status: PaymentStatus.SUCCEEDED,
        paidAt: now,
        lastEventAt: transactionCreatedAt(transaction),
      },
    });

    await this.audit.record(
      {
        companyId: reference.companyId,
        actorUserId: reference.userId,
        actorType: AuditActorType.USER,
        action: 'billing.payment_succeeded',
        entityType: 'Invoice',
        entityId: invoice.id,
        metadata: {
          provider: 'paymob',
          transactionId: String(transaction.id),
          mode: this.settings.mode,
        },
      },
      tx,
    );

    return {
      outcome: 'activated',
      notes: `subscription ${subscription.id} activated from Paymob transaction ${String(transaction.id)}`,
    };
  }
}

/** Paymob requires a full billing address; the profile supplies what it has. */
function billingDataFor(company: {
  name: string;
  email: string;
  phone: string | null;
  address: string | null;
}) {
  const [first, ...rest] = company.name.trim().split(/\s+/);
  return {
    firstName: first || 'Billing',
    lastName: rest.join(' ') || 'Contact',
    email: company.email,
    phoneNumber: company.phone ?? '',
    street: company.address ?? 'NA',
    building: 'NA',
    floor: 'NA',
    apartment: 'NA',
    city: 'Cairo',
    state: 'Cairo',
    country: 'EGY',
  };
}

function addInterval(from: Date, interval: BillingInterval): Date {
  const end = new Date(from);
  if (interval === BillingInterval.YEAR) end.setFullYear(end.getFullYear() + 1);
  else if (interval === BillingInterval.MONTH) end.setMonth(end.getMonth() + 1);
  else if (interval === BillingInterval.WEEK) end.setDate(end.getDate() + 7);
  else end.setDate(end.getDate() + 1);
  return end;
}

/** Invoices read as documents, so the number is sequential per company: PB-0001. */
async function nextInvoiceNumber(
  tx: { invoice: { count: (args: object) => Promise<number> } },
  companyId: string,
): Promise<string> {
  const issued = await tx.invoice.count({ where: { companyId } });
  return `PB-${String(issued + 1).padStart(4, '0')}`;
}

function transactionCreatedAt(transaction: Record<string, unknown>): Date {
  const raw = transaction.created_at;
  const created = new Date(typeof raw === 'string' ? raw : '');
  return Number.isNaN(created.getTime()) ? new Date() : created;
}

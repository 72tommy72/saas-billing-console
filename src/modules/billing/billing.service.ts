import {
  ConflictException,
  BadGatewayException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuditActorType, Prisma } from '@prisma/client';
import type Stripe from 'stripe';
import type { AuthUser } from '../../common/app-request';
import { CHECKOUT_BLOCKING_STATUSES } from '../../common/constants';
import { Page, pageArgs, toPage } from '../../common/pagination';
import type { EnvVars } from '../../config/env.validation';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { PaymentProviderInfo } from '../payments/payment-provider.info';
import { PaymobCheckoutService } from '../payments/paymob-checkout.service';
import { StripeService } from '../stripe/stripe.service';
import type {
  CreateCheckoutInput,
  ListInvoicesQuery,
} from './validation/billing.schemas';

const invoiceListSelect = {
  id: true,
  number: true,
  status: true,
  currency: true,
  subtotal: true,
  total: true,
  amountDue: true,
  amountPaid: true,
  amountRemaining: true,
  periodStart: true,
  periodEnd: true,
  dueDate: true,
  paidAt: true,
  attemptCount: true,
  nextPaymentAttempt: true,
  hostedInvoiceUrl: true,
  invoicePdfUrl: true,
  subscriptionId: true,
  createdAt: true,
} satisfies Prisma.InvoiceSelect;

export type InvoiceListItem = Prisma.InvoiceGetPayload<{
  select: typeof invoiceListSelect;
}>;

@Injectable()
export class BillingService {
  private readonly frontendUrl: string;
  private readonly allowPromotionCodes: boolean;
  private readonly automaticTax: boolean;

  constructor(
    private readonly prisma: PrismaService,
    private readonly stripe: StripeService,
    private readonly audit: AuditService,
    private readonly provider: PaymentProviderInfo,
    private readonly paymob: PaymobCheckoutService,
    config: ConfigService<EnvVars, true>,
  ) {
    this.frontendUrl = config
      .get('FRONTEND_URL', { infer: true })
      .replace(/\/+$/, '');
    this.allowPromotionCodes = config.get('STRIPE_ALLOW_PROMOTION_CODES', {
      infer: true,
    });
    this.automaticTax = config.get('STRIPE_AUTOMATIC_TAX', { infer: true });
  }

  /**
   * Starts a checkout for a plan with the configured provider. The local subscription
   * is NOT created here: it is created from the verified callback once the provider
   * confirms the payment. Stripe uses a Checkout Session; Paymob uses an intention and
   * its hosted page.
   */
  async createCheckout(
    actor: AuthUser,
    input: CreateCheckoutInput,
  ): Promise<{ sessionId: string; url: string; provider: string }> {
    const plan = await this.prisma.plan.findFirst({
      where: { id: input.planId, isActive: true },
    });
    if (!plan)
      throw new NotFoundException({
        code: 'PLAN_NOT_FOUND',
        message: 'Plan not found',
      });
    // Paymob prices the intention from the plan row, so no Stripe price is needed.
    if (this.provider.usesPaymob) return this.paymob.start(actor, plan);

    if (!plan.stripePriceId) {
      throw new ConflictException({
        code: 'PLAN_NOT_PURCHASABLE',
        message: 'This plan is not available for purchase',
      });
    }

    const stripePriceId = plan.stripePriceId;
    // One checkout at a time per company (transaction-scoped advisory lock). Holding a
    // transaction across the Stripe calls is deliberate: it is per company, rare and
    // short. Stripe is checked after previous sessions have been expired.
    return this.prisma.$transaction(
      async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`checkout:${actor.companyId}`}))`;

        const blocking = await tx.subscription.findFirst({
          where: {
            companyId: actor.companyId,
            status: { in: CHECKOUT_BLOCKING_STATUSES },
          },
          select: { id: true, status: true },
        });
        if (blocking) {
          throw new ConflictException({
            code: 'SUBSCRIPTION_ALREADY_ACTIVE',
            message:
              'The company already has a subscription; change plan instead',
            details: { subscriptionId: blocking.id, status: blocking.status },
          });
        }

        const customerId = await this.ensureStripeCustomer(actor.companyId);
        // A failed expiry is ambiguous, and Stripe may already have completed an
        // earlier payment whose webhook has not reached us yet.
        const expired =
          await this.stripe.expireOpenCheckoutSessions(customerId);
        const predecessor = await this.stripe.checkoutPredecessor(customerId);

        // Trials are only offered on a company's first subscription.
        const previousSubscriptions = await tx.subscription.count({
          where: { companyId: actor.companyId },
        });
        const trialDays = previousSubscriptions === 0 ? plan.trialDays : null;

        const session = await this.stripe.createCheckoutSession(
          this.checkoutParams(
            actor,
            plan.id,
            stripePriceId,
            customerId,
            trialDays,
          ),
          `checkout-${customerId}-${predecessor}`,
        );
        if (!session.url)
          throw new BadGatewayException({
            code: 'CHECKOUT_URL_MISSING',
            message: 'Stripe did not return a checkout URL',
          });

        await this.audit.record(
          {
            companyId: actor.companyId,
            actorUserId: actor.id,
            actorType: AuditActorType.USER,
            action: 'billing.checkout_started',
            entityType: 'Plan',
            entityId: plan.id,
            metadata: {
              checkoutSessionId: session.id,
              trialDays,
              expiredSessions: expired,
            },
          },
          tx,
        );
        return {
          sessionId: session.id,
          url: session.url,
          provider: 'stripe' as const,
        };
      },
      { timeout: 60_000 },
    );
  }

  async checkoutStatus(actor: AuthUser, id: string) {
    if (this.provider.usesPaymob) return this.paymob.status(actor, id);

    const company = await this.prisma.company.findUniqueOrThrow({
      where: { id: actor.companyId },
      select: { stripeCustomerId: true },
    });
    const notFound = () =>
      new NotFoundException({
        code: 'CHECKOUT_NOT_FOUND',
        message: 'Checkout not found',
      });
    if (!company.stripeCustomerId) throw notFound();
    const session = await this.stripe.retrieveCheckoutSession(id);
    if (
      session.customer !== company.stripeCustomerId ||
      session.mode !== 'subscription'
    )
      throw notFound();
    const stripeSubscriptionId =
      typeof session.subscription === 'string'
        ? session.subscription
        : session.subscription?.id;
    const projected = stripeSubscriptionId
      ? await this.prisma.subscription.findFirst({
          where: { companyId: actor.companyId, stripeSubscriptionId },
          select: { status: true },
        })
      : null;
    return {
      checkoutStatus: session.status,
      providerSubscriptionId: stripeSubscriptionId ?? null,
      subscriptionStatus: projected?.status ?? null,
    };
  }

  private checkoutParams(
    actor: AuthUser,
    planId: string,
    stripePriceId: string,
    customerId: string,
    trialDays: number | null,
  ): Stripe.Checkout.SessionCreateParams {
    return {
      mode: 'subscription',
      customer: customerId,
      client_reference_id: actor.companyId,
      line_items: [{ price: stripePriceId, quantity: 1 }],
      subscription_data: {
        metadata: { companyId: actor.companyId, planId },
        ...(trialDays ? { trial_period_days: trialDays } : {}),
      },
      metadata: { companyId: actor.companyId, planId, userId: actor.id },
      success_url: `${this.frontendUrl}/billing/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${this.frontendUrl}/billing/cancel`,
      allow_promotion_codes: this.allowPromotionCodes,
      ...(this.automaticTax
        ? {
            automatic_tax: { enabled: true },
            customer_update: { address: 'auto', name: 'auto' },
          }
        : {}),
    };
  }

  /** Stripe-hosted page where the customer manages cards, invoices and the plan. */
  async createPortalSession(actor: AuthUser): Promise<{ url: string }> {
    if (this.provider.usesPaymob) {
      // Paymob has no customer portal; saying so is better than a button that 500s.
      throw new ConflictException({
        code: 'NO_PROVIDER_PORTAL',
        message:
          'Paymob does not provide a customer portal. Cancel or change the plan from this console.',
      });
    }
    const company = await this.prisma.company.findUniqueOrThrow({
      where: { id: actor.companyId },
      select: { stripeCustomerId: true },
    });
    if (!company.stripeCustomerId) {
      throw new ConflictException({
        code: 'NO_BILLING_ACCOUNT',
        message:
          'The company has no billing account yet; subscribe to a plan first',
      });
    }
    const session = await this.stripe.createPortalSession(
      company.stripeCustomerId,
      `${this.frontendUrl}/billing`,
    );
    return { url: session.url };
  }

  async listInvoices(
    actor: AuthUser,
    query: ListInvoicesQuery,
  ): Promise<Page<InvoiceListItem>> {
    const rows = await this.prisma.invoice.findMany({
      where: {
        companyId: actor.companyId,
        ...(query.status ? { status: query.status } : {}),
      },
      select: invoiceListSelect,
      ...pageArgs(query),
    });
    return toPage(rows, query.limit);
  }

  async getInvoice(actor: AuthUser, id: string) {
    const invoice = await this.prisma.invoice.findFirst({
      where: { id, companyId: actor.companyId },
      select: {
        ...invoiceListSelect,
        lines: {
          select: {
            id: true,
            description: true,
            amount: true,
            currency: true,
            quantity: true,
            periodStart: true,
            periodEnd: true,
          },
          orderBy: { id: 'asc' },
        },
        payments: {
          select: {
            id: true,
            amount: true,
            amountRefunded: true,
            currency: true,
            status: true,
            paidAt: true,
          },
        },
      },
    });
    if (!invoice) {
      throw new NotFoundException({
        code: 'INVOICE_NOT_FOUND',
        message: 'Invoice not found',
      });
    }
    return invoice;
  }

  /** Returns the company's Stripe customer id, creating the customer on first use. */
  async ensureStripeCustomer(companyId: string): Promise<string> {
    const company = await this.prisma.company.findUniqueOrThrow({
      where: { id: companyId },
      select: { id: true, name: true, email: true, stripeCustomerId: true },
    });
    if (company.stripeCustomerId) return company.stripeCustomerId;

    const customer = await this.stripe.createCustomer({
      companyId: company.id,
      name: company.name,
      email: company.email,
    });
    const { count } = await this.prisma.company.updateMany({
      where: { id: company.id, stripeCustomerId: null },
      data: { stripeCustomerId: customer.id },
    });
    if (count === 1) return customer.id;
    // A concurrent request linked a customer first (same idempotency key => same customer).
    const current = await this.prisma.company.findUniqueOrThrow({
      where: { id: company.id },
      select: { stripeCustomerId: true },
    });
    return current.stripeCustomerId as string;
  }
}

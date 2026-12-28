-- Billing domain: integer money (minor units), status enums, unique Stripe ids,
-- invoices + line items, webhook event store, and financial retention rules.
--
-- Data conversion notes (existing rows are preserved):
--   * Plan.price / Payment.amount (DOUBLE PRECISION, major units) are converted to
--     INTEGER minor units with ROUND(x * 100). This assumes 2-decimal currencies.
--   * Free-text statuses are mapped onto the new enums (unknown values fall back to
--     INCOMPLETE / PENDING).
--   * Duplicate Stripe ids (possible before this migration) are NOT deleted: every
--     duplicate except the newest gets the suffix "__legacy_duplicate__<row id>" so the
--     new unique indexes can be created.
--   * Payment rows that exist before this migration were written by the removed,
--     unauthenticated POST /payments endpoint. They keep lastEventAt = NULL, which is
--     how they can be told apart from Stripe-verified payments.

-- CreateEnum
CREATE TYPE "BillingInterval" AS ENUM ('DAY', 'WEEK', 'MONTH', 'YEAR');

-- CreateEnum
CREATE TYPE "SubscriptionStatus" AS ENUM ('INCOMPLETE', 'INCOMPLETE_EXPIRED', 'TRIALING', 'ACTIVE', 'PAST_DUE', 'CANCELED', 'UNPAID', 'PAUSED');

-- CreateEnum
CREATE TYPE "InvoiceStatus" AS ENUM ('DRAFT', 'OPEN', 'PAID', 'UNCOLLECTIBLE', 'VOID');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('PENDING', 'SUCCEEDED', 'FAILED', 'REFUNDED', 'PARTIALLY_REFUNDED');

-- CreateEnum
CREATE TYPE "WebhookEventStatus" AS ENUM ('PENDING', 'PROCESSED', 'IGNORED', 'FAILED');

-- ---------------------------------------------------------------------------
-- Plan
-- ---------------------------------------------------------------------------
ALTER TABLE "Plan" ADD COLUMN     "unitAmount" INTEGER,
ADD COLUMN     "interval" "BillingInterval" NOT NULL DEFAULT 'MONTH',
ADD COLUMN     "trialDays" INTEGER,
ADD COLUMN     "stripeProductId" TEXT,
ADD COLUMN     "stripePriceId" TEXT,
ADD COLUMN     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

UPDATE "Plan" SET "unitAmount" = ROUND("price" * 100)::INTEGER, "currency" = lower("currency");

ALTER TABLE "Plan" ALTER COLUMN "unitAmount" SET NOT NULL;
ALTER TABLE "Plan" DROP COLUMN "price";
-- @updatedAt is maintained by Prisma, not by a database default.
ALTER TABLE "Plan" ALTER COLUMN "updatedAt" DROP DEFAULT;

-- ---------------------------------------------------------------------------
-- Subscription
-- ---------------------------------------------------------------------------
ALTER TABLE "Subscription" RENAME COLUMN "stripeSubId" TO "stripeSubscriptionId";
ALTER TABLE "Subscription" RENAME COLUMN "startDate" TO "currentPeriodStart";
ALTER TABLE "Subscription" RENAME COLUMN "endDate" TO "currentPeriodEnd";

ALTER TABLE "Subscription" ALTER COLUMN "currentPeriodStart" DROP NOT NULL,
ALTER COLUMN "currentPeriodEnd" DROP NOT NULL;

ALTER TABLE "Subscription" ADD COLUMN     "stripePriceId" TEXT,
ADD COLUMN     "unitAmount" INTEGER,
ADD COLUMN     "currency" TEXT,
ADD COLUMN     "interval" "BillingInterval",
ADD COLUMN     "cancelAtPeriodEnd" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "trialStart" TIMESTAMP(3),
ADD COLUMN     "trialEnd" TIMESTAMP(3),
ADD COLUMN     "startedAt" TIMESTAMP(3),
ADD COLUMN     "canceledAt" TIMESTAMP(3),
ADD COLUMN     "endedAt" TIMESTAMP(3),
ADD COLUMN     "lastEventAt" TIMESTAMP(3);

ALTER TABLE "Subscription" ALTER COLUMN "status" TYPE "SubscriptionStatus" USING (
    CASE lower(trim("status"))
        WHEN 'incomplete' THEN 'INCOMPLETE'
        WHEN 'incomplete_expired' THEN 'INCOMPLETE_EXPIRED'
        WHEN 'trialing' THEN 'TRIALING'
        WHEN 'active' THEN 'ACTIVE'
        WHEN 'past_due' THEN 'PAST_DUE'
        WHEN 'canceled' THEN 'CANCELED'
        WHEN 'cancelled' THEN 'CANCELED'
        WHEN 'unpaid' THEN 'UNPAID'
        WHEN 'paused' THEN 'PAUSED'
        ELSE 'INCOMPLETE'
    END
)::"SubscriptionStatus";

-- Keep every row, but make duplicate Stripe subscription ids unique.
UPDATE "Subscription" AS s
SET "stripeSubscriptionId" = s."stripeSubscriptionId" || '__legacy_duplicate__' || s."id"
FROM (
    SELECT "id", ROW_NUMBER() OVER (PARTITION BY "stripeSubscriptionId" ORDER BY "createdAt" DESC, "id") AS rn
    FROM "Subscription"
) AS d
WHERE d."id" = s."id" AND d.rn > 1;

-- Billing history must never disappear with a company: CASCADE -> RESTRICT.
ALTER TABLE "Subscription" DROP CONSTRAINT "Subscription_companyId_fkey";
ALTER TABLE "Subscription" ADD CONSTRAINT "Subscription_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- Invoice + InvoiceLineItem
-- ---------------------------------------------------------------------------
-- CreateTable
CREATE TABLE "Invoice" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "subscriptionId" TEXT,
    "stripeInvoiceId" TEXT NOT NULL,
    "stripeSubscriptionId" TEXT,
    "number" TEXT,
    "status" "InvoiceStatus" NOT NULL,
    "currency" TEXT NOT NULL,
    "subtotal" INTEGER NOT NULL,
    "total" INTEGER NOT NULL,
    "amountDue" INTEGER NOT NULL,
    "amountPaid" INTEGER NOT NULL,
    "amountRemaining" INTEGER NOT NULL,
    "hostedInvoiceUrl" TEXT,
    "invoicePdfUrl" TEXT,
    "periodStart" TIMESTAMP(3),
    "periodEnd" TIMESTAMP(3),
    "dueDate" TIMESTAMP(3),
    "paidAt" TIMESTAMP(3),
    "attemptCount" INTEGER NOT NULL DEFAULT 0,
    "nextPaymentAttempt" TIMESTAMP(3),
    "lastEventAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Invoice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InvoiceLineItem" (
    "id" TEXT NOT NULL,
    "invoiceId" TEXT NOT NULL,
    "stripeLineItemId" TEXT NOT NULL,
    "description" TEXT,
    "amount" INTEGER NOT NULL,
    "currency" TEXT NOT NULL,
    "quantity" INTEGER,
    "stripePriceId" TEXT,
    "periodStart" TIMESTAMP(3),
    "periodEnd" TIMESTAMP(3),

    CONSTRAINT "InvoiceLineItem_pkey" PRIMARY KEY ("id")
);

-- ---------------------------------------------------------------------------
-- Payment
-- ---------------------------------------------------------------------------
ALTER TABLE "Payment" RENAME COLUMN "invoiceId" TO "legacyInvoiceRef";

ALTER TABLE "Payment" ADD COLUMN     "invoiceId" TEXT,
ADD COLUMN     "stripeChargeId" TEXT,
ADD COLUMN     "amountRefunded" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "failureMessage" TEXT,
ADD COLUMN     "paidAt" TIMESTAMP(3),
ADD COLUMN     "lastEventAt" TIMESTAMP(3);

ALTER TABLE "Payment" ALTER COLUMN "amount" TYPE INTEGER USING ROUND("amount" * 100)::INTEGER;

UPDATE "Payment" SET "currency" = lower("currency");

ALTER TABLE "Payment" ALTER COLUMN "status" TYPE "PaymentStatus" USING (
    CASE lower(trim("status"))
        WHEN 'pending' THEN 'PENDING'
        WHEN 'succeeded' THEN 'SUCCEEDED'
        WHEN 'failed' THEN 'FAILED'
        WHEN 'refunded' THEN 'REFUNDED'
        WHEN 'partially_refunded' THEN 'PARTIALLY_REFUNDED'
        ELSE 'PENDING'
    END
)::"PaymentStatus";

-- Keep every row, but make duplicate Stripe payment ids unique.
UPDATE "Payment" AS p
SET "stripePaymentId" = p."stripePaymentId" || '__legacy_duplicate__' || p."id"
FROM (
    SELECT "id", ROW_NUMBER() OVER (PARTITION BY "stripePaymentId" ORDER BY "createdAt" DESC, "id") AS rn
    FROM "Payment"
) AS d
WHERE d."id" = p."id" AND d.rn > 1;

-- ---------------------------------------------------------------------------
-- WebhookEvent
-- ---------------------------------------------------------------------------
-- CreateTable
CREATE TABLE "WebhookEvent" (
    "id" TEXT NOT NULL,
    "stripeEventId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "status" "WebhookEventStatus" NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 1,
    "payload" JSONB NOT NULL,
    "lastError" TEXT,
    "notes" TEXT,
    "eventCreatedAt" TIMESTAMP(3) NOT NULL,
    "processedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WebhookEvent_pkey" PRIMARY KEY ("id")
);

-- ---------------------------------------------------------------------------
-- Indexes
-- ---------------------------------------------------------------------------
-- CreateIndex
CREATE UNIQUE INDEX "Plan_stripeProductId_key" ON "Plan"("stripeProductId");

-- CreateIndex
CREATE UNIQUE INDEX "Plan_stripePriceId_key" ON "Plan"("stripePriceId");

-- CreateIndex
CREATE UNIQUE INDEX "Subscription_stripeSubscriptionId_key" ON "Subscription"("stripeSubscriptionId");

-- CreateIndex
CREATE INDEX "Subscription_companyId_status_idx" ON "Subscription"("companyId", "status");

-- CreateIndex
CREATE INDEX "Subscription_planId_idx" ON "Subscription"("planId");

-- CreateIndex
CREATE UNIQUE INDEX "Invoice_stripeInvoiceId_key" ON "Invoice"("stripeInvoiceId");

-- CreateIndex
CREATE INDEX "Invoice_companyId_createdAt_idx" ON "Invoice"("companyId", "createdAt");

-- CreateIndex
CREATE INDEX "Invoice_subscriptionId_idx" ON "Invoice"("subscriptionId");

-- CreateIndex
CREATE INDEX "Invoice_stripeSubscriptionId_idx" ON "Invoice"("stripeSubscriptionId");

-- CreateIndex
CREATE INDEX "InvoiceLineItem_invoiceId_idx" ON "InvoiceLineItem"("invoiceId");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_stripePaymentId_key" ON "Payment"("stripePaymentId");

-- CreateIndex
CREATE INDEX "Payment_companyId_createdAt_idx" ON "Payment"("companyId", "createdAt");

-- CreateIndex
CREATE INDEX "Payment_userId_idx" ON "Payment"("userId");

-- CreateIndex
CREATE INDEX "Payment_invoiceId_idx" ON "Payment"("invoiceId");

-- CreateIndex
CREATE UNIQUE INDEX "WebhookEvent_stripeEventId_key" ON "WebhookEvent"("stripeEventId");

-- CreateIndex
CREATE INDEX "WebhookEvent_status_createdAt_idx" ON "WebhookEvent"("status", "createdAt");

-- CreateIndex
CREATE INDEX "WebhookEvent_type_idx" ON "WebhookEvent"("type");

-- ---------------------------------------------------------------------------
-- Foreign keys
-- ---------------------------------------------------------------------------
-- AddForeignKey
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "Subscription"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InvoiceLineItem" ADD CONSTRAINT "InvoiceLineItem_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "Invoice"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "Invoice"("id") ON DELETE SET NULL ON UPDATE CASCADE;

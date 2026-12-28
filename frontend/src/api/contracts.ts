/** The JSON wire shapes used by the customer console. Dates serialize as ISO strings. */
export type Role = 'USER' | 'ADMIN' | 'SUPER_ADMIN';
export type Interval = 'DAY' | 'WEEK' | 'MONTH' | 'YEAR';
export type SubscriptionStatus =
  | 'INCOMPLETE'
  | 'INCOMPLETE_EXPIRED'
  | 'TRIALING'
  | 'ACTIVE'
  | 'PAST_DUE'
  | 'CANCELED'
  | 'UNPAID'
  | 'PAUSED';
export type InvoiceStatus =
  'DRAFT' | 'OPEN' | 'PAID' | 'UNCOLLECTIBLE' | 'VOID';
export type PaymentStatus =
  'PENDING' | 'SUCCEEDED' | 'FAILED' | 'PARTIALLY_REFUNDED' | 'REFUNDED';
export type Features = Record<string, boolean | number | string>;
export interface Page<T> {
  data: T[];
  nextCursor: string | null;
}
export interface AuthUser {
  id: string;
  email: string;
  name: string | null;
  role: Role;
  companyId: string;
}
export interface Company {
  id: string;
  name: string;
  email: string;
}
export interface Me extends AuthUser {
  emailVerified: boolean;
  emailVerifiedAt: string | null;
  mfaEnabled: boolean;
  company: Company;
}
export interface LoginInput {
  email: string;
  password: string;
  remember?: boolean;
}
export interface RegisterInput {
  companyName: string;
  companyEmail?: string;
  name: string;
  email: string;
  password: string;
}
export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  refreshTokenExpiresAt: string;
}
export type LoginReply =
  | (TokenPair & { user: AuthUser })
  | { mfaRequired: true; mfaToken: string; expiresIn: number };
export interface Plan {
  id: string;
  name: string;
  description: string | null;
  unitAmount: number;
  currency: string;
  interval: Interval;
  trialDays: number | null;
  features: Features;
  isActive: boolean;
}
export interface Subscription {
  id: string;
  stripeSubscriptionId: string;
  plan: Pick<Plan, 'id' | 'name' | 'unitAmount' | 'currency' | 'interval'>;
  status: SubscriptionStatus;
  cancelAtPeriodEnd: boolean;
  currentPeriodStart: string | null;
  currentPeriodEnd: string | null;
  startedAt: string | null;
  trialEnd: string | null;
  unitAmount: number | null;
  currency: string | null;
  interval: Interval | null;
}
export interface Entitlements {
  hasActiveSubscription: boolean;
  subscriptionStatus: SubscriptionStatus | null;
  plan: { id: string; name: string } | null;
  features: Features;
  limits: { maxUsers: number | null };
  usage: { users: number; pendingInvitations: number };
}
export interface Invoice {
  id: string;
  number: string | null;
  status: InvoiceStatus;
  currency: string;
  subtotal: number;
  total: number;
  amountDue: number;
  amountPaid: number;
  amountRemaining: number;
  createdAt: string;
  periodStart: string | null;
  periodEnd: string | null;
  dueDate: string | null;
  paidAt: string | null;
  attemptCount: number;
  nextPaymentAttempt: string | null;
  hostedInvoiceUrl: string | null;
  invoicePdfUrl: string | null;
}
export interface PaymentRecord {
  id: string;
  amount: number;
  amountRefunded: number;
  currency: string;
  status: PaymentStatus;
  paidAt: string | null;
}
export interface Payment extends PaymentRecord {
  failureMessage: string | null;
  createdAt: string;
}
export interface InvoiceDetail extends Invoice {
  lines: {
    id: string;
    description: string | null;
    amount: number;
    currency: string;
    quantity: number | null;
    periodStart: string | null;
    periodEnd: string | null;
  }[];
  payments: PaymentRecord[];
}
/** Which provider takes card payments in this deployment, and in which mode. */
export interface PaymentProviderInfo {
  provider: 'stripe' | 'paymob';
  mode: 'test' | 'live' | 'unknown';
  configured: boolean;
  currency: string | null;
  note: string;
}

export interface CheckoutStatus {
  /** Provider-neutral: a Stripe subscription id or a Paymob correlation id. */
  checkoutStatus: 'open' | 'complete' | 'expired' | null;
  providerSubscriptionId: string | null;
  subscriptionStatus: SubscriptionStatus | null;
}
export interface ApiErrorBody {
  statusCode?: number;
  code?: string;
  message?: string;
  requestId?: string;
}

/** Team, payments, audit, settings and platform console shapes. */
export interface Member {
  id: string;
  email: string;
  name: string | null;
  role: Role;
  companyId: string;
  emailVerifiedAt: string | null;
  mfaEnabledAt: string | null;
  createdAt: string;
  updatedAt: string;
}
export type InvitationState = 'PENDING' | 'EXPIRED' | 'ACCEPTED' | 'REVOKED';
export type InvitationFilter = 'pending' | 'expired' | 'accepted' | 'revoked';
export interface Invitation {
  id: string;
  email: string;
  name: string | null;
  role: Role;
  status: InvitationState;
  expiresAt: string;
  acceptedAt: string | null;
  createdAt: string;
  invitedBy: { id: string; name: string | null; email: string } | null;
}
export interface InvitationPreview {
  email: string;
  name: string | null;
  role: Role;
  companyName: string;
  invitedByName: string | null;
  expiresAt: string;
}
export interface PaymentRow {
  id: string;
  amount: number;
  amountRefunded: number;
  currency: string;
  status: PaymentStatus;
  failureMessage: string | null;
  paidAt: string | null;
  createdAt: string;
  updatedAt: string;
  invoice: { id: string; number: string | null } | null;
}
export type AuditActor = 'USER' | 'SYSTEM' | 'STRIPE';
export interface AuditEntry {
  id: string;
  companyId: string | null;
  actorType: AuditActor;
  actorUserId: string | null;
  actor: {
    id: string | null;
    email: string | null;
    name: string | null;
  } | null;
  action: string;
  entityType: string;
  entityId: string | null;
  metadata: unknown;
  requestId: string | null;
  createdAt: string;
}
export interface CompanyProfile {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  address: string | null;
  hasBillingAccount: boolean;
  createdAt: string;
  updatedAt: string;
}
export interface AdminMetrics {
  activeCompanies: number;
  subscriptionsByStatus: Record<SubscriptionStatus, number>;
  mrr: Record<string, number>;
  webhooks: {
    failedTotal: number;
    failedLast24h: number;
    stuckPending: number;
  };
  lastReconciliation: {
    at: string;
    trigger: 'manual' | 'scheduled';
    summary: unknown;
  } | null;
  companiesWithDuplicateSubscriptions: string[];
  generatedAt: string;
}
export interface AdminCompany {
  id: string;
  name: string;
  email: string;
  deletedAt: string | null;
  createdAt: string;
  userCount: number;
  currentSubscription: {
    id: string;
    status: SubscriptionStatus;
    currentPeriodEnd: string | null;
    cancelAtPeriodEnd: boolean;
    plan: { id: string; name: string };
  } | null;
}
export type WebhookEventStatus = 'PENDING' | 'PROCESSED' | 'IGNORED' | 'FAILED';
export interface WebhookEvent {
  id: string;
  stripeEventId: string;
  type: string;
  status: WebhookEventStatus;
  attempts: number;
  lastError: string | null;
  notes: string | null;
  eventCreatedAt: string;
  processedAt: string | null;
  createdAt: string;
  updatedAt: string;
}
export interface WebhookEventDetail extends WebhookEvent {
  payload: unknown;
}
export interface ReconciliationReport {
  startedAt: string;
  finishedAt: string;
  checked: number;
  created: number;
  updated: number;
  unchanged: number;
  skipped: { stripeSubscriptionId: string; reason: string }[];
  errors: { stripeSubscriptionId: string; error: string }[];
  missingInStripe: string[];
  truncated: boolean;
}
export interface AdminPlan extends Plan {
  stripePriceId: string;
  stripeProductId: string;
}
export interface PlanInput {
  name: string;
  description: string | null;
  unitAmount: number;
  currency: string;
  interval: Interval;
  trialDays: number | null;
  features: Features;
  isActive?: boolean;
}
export interface MfaSetup {
  secret: string;
  otpauthUrl: string;
}

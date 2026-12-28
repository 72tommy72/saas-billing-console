import type {
  AdminCompany,
  AdminMetrics,
  AdminPlan,
  ApiErrorBody,
  AuditActor,
  AuditEntry,
  AuthUser,
  CheckoutStatus,
  CompanyProfile,
  Entitlements,
  Invitation,
  InvitationFilter,
  InvitationPreview,
  Invoice,
  InvoiceDetail,
  InvoiceStatus,
  LoginInput,
  Me,
  Member,
  MfaSetup,
  Page,
  Payment,
  PaymentRow,
  PaymentProviderInfo,
  PaymentStatus,
  Plan,
  PlanInput,
  ReconciliationReport,
  RegisterInput,
  Role,
  Subscription,
  TokenPair,
  WebhookEvent,
  WebhookEventDetail,
  WebhookEventStatus,
} from './contracts';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly body: ApiErrorBody,
  ) {
    super(body.message ?? 'The request could not be completed.');
  }
}
// The console talks to the deployed API directly; the origin is allowed by the API's CORS list.
const API_BASE =
  ((import.meta.env.VITE_API_URL as string | undefined) ?? 'https://saas-billing-api-tan.vercel.app/api/v1').replace(/\/+$/, '');

type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE';
async function request<T>(
  path: string,
  options: { method?: Method; body?: unknown; signal?: AbortSignal } = {},
): Promise<T> {
  const { method = 'GET', body, signal } = options;
  const res = await fetch(`/console-api${path}`, {
    method,
    signal,
    ...(body === undefined
      ? {}
      : {
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }),
  });
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (!res.ok)
    throw new ApiError(
      res.status,
      data ?? {
        message: 'Billing Console could not reach the API. Try again.',
      },
    );
  return data as T;
}
function query(params: Record<string, string | number | boolean | undefined>) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params))
    if (value !== undefined && value !== '') search.set(key, String(value));
  const text = search.toString();
  return text ? `?${text}` : '';
}
export function subscription(signal?: AbortSignal) {
  return request<Subscription>('/subscriptions/current', { signal }).catch(
    (err: unknown) => {
      if (err instanceof ApiError && err.body.code === 'NO_ACTIVE_SUBSCRIPTION')
        return null;
      throw err;
    },
  );
}
export interface AuditFilters {
  action?: string;
  entityType?: string;
  actorType?: AuditActor;
  from?: string;
  to?: string;
  companyId?: string;
}
export interface CompanyFilters {
  search?: string;
  includeDeactivated?: boolean;
}
export interface WebhookFilters {
  status?: WebhookEventStatus;
  type?: string;
}
export const api = {
  config: () => request<{ simulated: boolean }>('/config'),
  login: (data: LoginInput) =>
    request<{ user?: AuthUser; mfaRequired?: true }>('/auth/login', {
      method: 'POST',
      body: data,
    }),
  mfa: (code: string) =>
    request<{ user: AuthUser }>('/auth/login/mfa', {
      method: 'POST',
      body: { code },
    }),
  register: (data: RegisterInput) =>
    request<{ user: AuthUser }>('/auth/register', {
      method: 'POST',
      body: data,
    }),
  logout: () => request<void>('/auth/logout', { method: 'POST', body: {} }),
  me: (signal?: AbortSignal) => request<Me>('/auth/me', { signal }),
  resendEmail: () =>
    request<void>('/auth/resend-verification', { method: 'POST', body: {} }),
  verifyEmail: (token: string) =>
    request<{ emailVerified: true }>('/auth/verify-email', {
      method: 'POST',
      body: { token },
    }),
  requestReset: (email: string) =>
    request<{ message: string }>('/auth/forgot-password', {
      method: 'POST',
      body: { email },
    }),
  reset: (token: string, newPassword: string) =>
    request<void>('/auth/reset-password', {
      method: 'POST',
      body: { token, newPassword },
    }),
  plans: () => request<Plan[]>('/plans'),
  checkout: (planId: string) =>
    request<{ sessionId: string; url: string }>('/billing/checkout', {
      method: 'POST',
      body: { planId },
    }),
  checkoutStatus: (id: string, signal?: AbortSignal) =>
    request<CheckoutStatus>(`/billing/checkout/${encodeURIComponent(id)}`, {
      signal,
    }),
  paymentProvider: () =>
    request<PaymentProviderInfo>('/billing/payment-provider'),
  portal: () =>
    request<{ url: string }>('/billing/portal', { method: 'POST', body: {} }),
  entitlements: () => request<Entitlements>('/entitlements'),
  subscription,
  cancel: (atPeriodEnd: boolean) =>
    request<Subscription>('/subscriptions/current/cancel', {
      method: 'POST',
      body: { atPeriodEnd },
    }),
  resume: () =>
    request<Subscription>('/subscriptions/current/resume', {
      method: 'POST',
      body: {},
    }),
  changePlan: (planId: string) =>
    request<Subscription>('/subscriptions/current/change-plan', {
      method: 'POST',
      body: { planId },
    }),
  invoices: (status?: InvoiceStatus, cursor?: string, limit = 8) =>
    request<Page<Invoice>>(
      `/billing/invoices${query({ limit, status, cursor })}`,
    ),
  invoice: (id: string) =>
    request<InvoiceDetail>(`/billing/invoices/${encodeURIComponent(id)}`),
  lastPayment: () => request<Page<Payment>>('/payments?limit=1'),
  completeDemo: (id: string) =>
    request<{ url: string }>(`/demo/complete/${encodeURIComponent(id)}`, {
      method: 'POST',
      body: {},
    }),
  demoDocument: (id: string) =>
    `/console-api/demo/invoice/${encodeURIComponent(id)}.pdf`,

  // Team
  members: (cursor?: string, limit = 50) =>
    request<Page<Member>>(`/users${query({ limit, cursor })}`),
  updateMember: (
    id: string,
    input: { name?: string; role?: Role; password?: string },
  ) =>
    request<Member>(`/users/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: input,
    }),
  removeMember: (id: string) =>
    request<void>(`/users/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      body: {},
    }),
  resetMemberMfa: (id: string) =>
    request<void>(`/users/${encodeURIComponent(id)}/mfa`, {
      method: 'DELETE',
      body: {},
    }),
  invitations: (status?: InvitationFilter, cursor?: string, limit = 50) =>
    request<Page<Invitation>>(
      `/invitations${query({ limit, status, cursor })}`,
    ),
  invite: (input: { email: string; name?: string; role: Role }) =>
    request<Invitation>('/invitations', { method: 'POST', body: input }),
  resendInvitation: (id: string) =>
    request<Invitation>(`/invitations/${encodeURIComponent(id)}/resend`, {
      method: 'POST',
      body: {},
    }),
  revokeInvitation: (id: string) =>
    request<void>(`/invitations/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      body: {},
    }),
  previewInvitation: (token: string) =>
    request<InvitationPreview>('/invitations/preview', {
      method: 'POST',
      body: { token },
    }),
  acceptInvitation: (input: {
    token: string;
    name: string;
    password: string;
  }) =>
    request<TokenPair & { user: AuthUser }>('/invitations/accept', {
      method: 'POST',
      body: input,
    }),

  // Payments
  payments: (status?: PaymentStatus, cursor?: string, limit = 8) =>
    request<Page<PaymentRow>>(`/payments${query({ limit, status, cursor })}`),
  payment: (id: string) =>
    request<PaymentRow>(`/payments/${encodeURIComponent(id)}`),

  // Audit
  auditLog: (filters: AuditFilters, cursor?: string, limit = 8) =>
    request<Page<AuditEntry>>(
      `/audit-logs${query({ ...filters, limit, cursor })}`,
    ),
  platformAuditLog: (filters: AuditFilters, cursor?: string, limit = 8) =>
    request<Page<AuditEntry>>(
      `/admin/audit-logs${query({ ...filters, limit, cursor })}`,
    ),

  // Settings and account security
  company: () => request<CompanyProfile>('/company'),
  updateCompany: (input: {
    name?: string;
    email?: string;
    phone?: string | null;
    address?: string | null;
  }) => request<CompanyProfile>('/company', { method: 'PATCH', body: input }),
  updateProfile: (name: string) =>
    request<AuthUser>('/auth/me', { method: 'PATCH', body: { name } }),
  changePassword: (currentPassword: string, newPassword: string) =>
    request<void>('/auth/change-password', {
      method: 'POST',
      body: { currentPassword, newPassword },
    }),
  changeEmail: (newEmail: string, password: string) =>
    request<{ message: string }>('/auth/change-email', {
      method: 'POST',
      body: { newEmail, password },
    }),
  confirmEmailChange: (token: string) =>
    request<{ email: string }>('/auth/confirm-email-change', {
      method: 'POST',
      body: { token },
    }),
  logoutOthers: () =>
    request<TokenPair>('/auth/logout-others', { method: 'POST', body: {} }),
  mfaSetup: () =>
    request<MfaSetup>('/auth/mfa/setup', { method: 'POST', body: {} }),
  mfaEnable: (password: string, code: string) =>
    request<{ recoveryCodes: string[] }>('/auth/mfa/enable', {
      method: 'POST',
      body: { password, code },
    }),
  mfaDisable: (password: string, code: string) =>
    request<void>('/auth/mfa/disable', {
      method: 'POST',
      body: { password, code },
    }),
  mfaRecoveryCodes: (code: string) =>
    request<{ recoveryCodes: string[] }>('/auth/mfa/recovery-codes', {
      method: 'POST',
      body: { code },
    }),

  // Platform console
  adminMetrics: () => request<AdminMetrics>('/admin/metrics'),
  adminCompanies: (filters: CompanyFilters, cursor?: string, limit = 10) =>
    request<Page<AdminCompany>>(
      `/admin/companies${query({ ...filters, limit, cursor })}`,
    ),
  deactivateCompany: (id: string) =>
    request<AdminCompany>(
      `/admin/companies/${encodeURIComponent(id)}/deactivate`,
      { method: 'POST', body: {} },
    ),
  reactivateCompany: (id: string) =>
    request<AdminCompany>(
      `/admin/companies/${encodeURIComponent(id)}/reactivate`,
      { method: 'POST', body: {} },
    ),
  webhookEvents: (filters: WebhookFilters, cursor?: string, limit = 8) =>
    request<Page<WebhookEvent>>(
      `/admin/webhook-events${query({ ...filters, limit, cursor })}`,
    ),
  webhookEvent: (id: string) =>
    request<WebhookEventDetail>(
      `/admin/webhook-events/${encodeURIComponent(id)}`,
    ),
  retryWebhookEvent: (id: string) =>
    request<WebhookEventDetail>(
      `/admin/webhook-events/${encodeURIComponent(id)}/retry`,
      { method: 'POST', body: {} },
    ),
  reconcile: (maxSubscriptions: number) =>
    request<ReconciliationReport>('/admin/reconciliation/run', {
      method: 'POST',
      body: { maxSubscriptions },
    }),
  adminPlans: () => request<AdminPlan[]>('/plans?includeInactive=true'),
  createPlan: (input: PlanInput) =>
    request<AdminPlan>('/plans', { method: 'POST', body: input }),
  updatePlan: (id: string, input: Partial<PlanInput>) =>
    request<AdminPlan>(`/plans/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: input,
    }),
  archivePlan: (id: string) =>
    request<AdminPlan>(`/plans/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      body: {},
    }),
};

// Session rides in an httpOnly cookie set by the API; no token is kept here.



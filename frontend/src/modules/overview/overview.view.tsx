// Layout and utility classes follow the supplied Stitch screen.
import type { WorkspaceViewProps } from '../../components/workspace';
import { hasPortal, providerName, useProvider } from '../../components/use-provider';
import { WorkspaceShell } from '../../components/workspace-shell';
import type {
  Subscription,
  Entitlements,
  Invoice,
  Payment,
} from '../../api/contracts';
import {
  money,
  cadence,
  date,
  seatSummary,
  featureLabels,
  statusClasses,
  daysUntil,
} from '../billing/format';

interface Props extends WorkspaceViewProps {
  subscription: Subscription | null;
  entitlements: Entitlements;
  invoices: Invoice[];
  lastPayment: Payment | null;
  retryAt: string | null;
  notice: string;
  dismissed: boolean;
  busy: boolean;
  resend: () => void;
  dismiss: () => void;
  portal: () => void;
  openInvoice: (id: string) => void;
}
export function OverviewView(p: Props) {
  const provider = useProvider();
  const seats = seatSummary(p.entitlements);
  const labels = featureLabels(p.entitlements.features);
  return (
    <WorkspaceShell {...p} active="overview">
      <div className="max-w-7xl mx-auto px-space-lg py-space-lg">
        <div className="flex flex-col w-full gap-space-lg">
          {p.notice && (
            <p role="status" className="rounded-lg p-3 bg-secondary-container">
              {p.notice}
            </p>
          )}
          {!p.me.emailVerified && !p.dismissed && (
            <div
              className="flex items-center justify-between px-space-md py-space-sm bg-secondary-container/40 rounded-lg shadow-sm transition-all duration-200"
              id="email-confirmation-banner"
            >
              <div className="flex items-center gap-space-sm">
                <span className="material-symbols-outlined text-primary text-[18px]">
                  {'mark_email_unread'}
                </span>
                <p className="font-body-dense text-body-dense text-on-surface">
                  {' Please confirm your email address '}
                  <span className="font-body-medium text-body-medium text-on-surface">
                    {p.me.email}
                  </span>
                  {'. '}
                  <button
                    className="ml-space-xs font-body-medium text-body-medium text-primary underline hover:text-on-primary-fixed-variant focus:outline-none transition-colors"
                    type="button"
                    onClick={p.resend}
                  >
                    {' Resend email '}
                  </button>
                </p>
              </div>
              <button
                aria-label="Dismiss banner"
                className="p-1 text-secondary hover:text-on-surface rounded transition-colors focus:outline-none"
                type="button"
                onClick={p.dismiss}
              >
                <span className="material-symbols-outlined text-[18px]">
                  {'close'}
                </span>
              </button>
            </div>
          )}
          {p.lastPayment?.status === 'FAILED' && !!p.retryAt && (
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-space-md p-space-md bg-amber-50 rounded-xl shadow-sm">
              <div className="flex items-start sm:items-center gap-space-sm">
                <div className="w-8 h-8 rounded-lg bg-amber-100 flex items-center justify-center shrink-0">
                  <span
                    className="material-symbols-outlined text-amber-600 text-[20px]"
                    style={{ fontVariationSettings: "'FILL' 1" }}
                  >
                    {'warning'}
                  </span>
                </div>
                <p className="font-body-dense text-body-dense text-amber-950">
                  {" Your last payment failed. We'll retry on "}
                  <span className="font-body-medium text-body-medium">
                    {date(p.retryAt)}
                  </span>
                  {'. Update your payment method to avoid interruption. '}
                </p>
              </div>
              <button
                className="shrink-0 h-10 px-4 rounded-lg bg-white text-amber-900 font-body-medium text-body-medium shadow-sm hover:bg-amber-100/60 active:bg-amber-100 transition-colors focus:outline-none flex items-center gap-space-xs"
                type="button"
                onClick={p.portal}
              >
                <span className="material-symbols-outlined text-[18px] text-amber-700">
                  {'credit_card'}
                </span>
                <span>{'Update payment method'}</span>
              </button>
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-space-md">
            <div className="bg-surface-container-lowest rounded-xl p-space-lg shadow-sm flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="font-caption text-caption text-secondary">
                  {'Current plan'}
                </span>
                <span
                  className={
                    'inline-flex items-center px-2.5 py-0.5 rounded-full text-caption-medium font-caption-medium ' +
                    statusClasses(p.subscription?.status)
                  }
                >
                  {p.subscription?.status ?? 'NONE'}
                </span>
              </div>
              <div className="mt-space-md">
                <div className="font-page-title text-page-title text-on-surface">
                  {p.subscription?.plan.name ?? 'No plan'}
                </div>
                <p className="mt-1 font-caption text-caption text-secondary">
                  {p.subscription
                    ? `${money(p.subscription.unitAmount, p.subscription.currency)} ${cadence(p.subscription.interval ?? p.subscription.plan.interval)}`
                    : 'Choose a plan to get started'}
                </p>
              </div>
              <div className="mt-space-md pt-space-xs flex items-center gap-1 text-primary">
                <span className="font-caption text-caption text-secondary">
                  {p.subscription?.cancelAtPeriodEnd
                    ? 'Cancellation scheduled'
                    : 'Subscription billing'}
                </span>
              </div>
            </div>
            <div className="bg-surface-container-lowest rounded-xl p-space-lg shadow-sm flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="font-caption text-caption text-secondary">
                  {'Renews on'}
                </span>
                <span className="material-symbols-outlined text-secondary text-[18px]">
                  {'calendar_today'}
                </span>
              </div>
              <div className="mt-space-md">
                <div className="font-page-title text-page-title text-on-surface">
                  {date(p.subscription?.currentPeriodEnd)}
                </div>
                <p className="mt-1 font-caption text-caption text-secondary">
                  {p.subscription?.cancelAtPeriodEnd
                    ? 'Access ends at period close'
                    : 'Current billing period ends'}
                </p>
              </div>
              <div className="mt-space-md pt-space-xs flex items-center gap-1 text-secondary">
                <span className="material-symbols-outlined text-[14px]">
                  {'schedule'}
                </span>
                <span className="font-caption text-caption text-secondary">
                  {daysUntil(p.subscription?.currentPeriodEnd)}
                </span>
              </div>
            </div>
            <div className="bg-surface-container-lowest rounded-xl p-space-lg shadow-sm flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="font-caption text-caption text-secondary">
                  {'Team seats'}
                </span>
                <span className="material-symbols-outlined text-secondary text-[18px]">
                  {'group'}
                </span>
              </div>
              <div className="mt-space-md">
                <div className="font-page-title text-page-title text-on-surface">
                  {seats.usedText}
                </div>
                <div className="mt-2 w-full h-2 rounded-full bg-surface-container-highest overflow-hidden">
                  <div
                    className="h-full bg-primary rounded-full"
                    style={{ width: `${seats.percent ?? 0}%` }}
                  ></div>
                </div>
              </div>
              <div className="mt-space-md pt-space-xs flex items-center justify-between">
                <span className="font-caption text-caption text-secondary">
                  {seats.remainingText}
                </span>
                <span className="font-caption-medium text-caption-medium text-primary">
                  {seats.percent === null ? '' : `${seats.percent}%`}
                </span>
              </div>
            </div>
            <div className="bg-surface-container-lowest rounded-xl p-space-lg shadow-sm flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="font-caption text-caption text-secondary">
                  {'Last payment'}
                </span>
                <span
                  className={
                    'inline-flex items-center px-2.5 py-0.5 rounded-full text-caption-medium font-caption-medium ' +
                    statusClasses(p.lastPayment?.status)
                  }
                >
                  {p.lastPayment?.status ?? 'NONE'}
                </span>
              </div>
              <div className="mt-space-md">
                <div className="font-page-title text-page-title text-on-surface tabular-nums">
                  {money(p.lastPayment?.amount, p.lastPayment?.currency)}
                </div>
                <p className="mt-1 font-caption text-caption text-secondary">
                  {date(p.lastPayment?.paidAt ?? p.lastPayment?.createdAt)}
                </p>
              </div>
              <div className="mt-space-md pt-space-xs flex items-center gap-1 text-error">
                {p.lastPayment?.status === 'FAILED' && (
                  <span className="material-symbols-outlined text-[14px]">
                    {'error'}
                  </span>
                )}
                <span
                  className={
                    p.lastPayment?.status === 'FAILED'
                      ? 'font-caption text-caption text-error'
                      : 'font-caption text-caption text-secondary'
                  }
                >
                  {p.lastPayment?.failureMessage ??
                    (p.lastPayment
                      ? 'Latest recorded payment'
                      : 'No payment recorded')}
                </span>
              </div>
            </div>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-space-lg items-start">
            <div className="lg:col-span-5 bg-surface-container-lowest rounded-xl p-space-lg shadow-sm flex flex-col justify-between h-full">
              <div>
                <div className="flex items-center justify-between pb-space-md mb-space-md bg-surface-container-low/40 -mx-space-lg -mt-space-lg px-space-lg pt-space-lg rounded-t-xl">
                  <div className="flex items-center gap-space-xs">
                    <h2 className="font-section-title text-section-title text-on-surface">
                      {'Plan features'}
                    </h2>
                    <span className="px-2 py-0.5 rounded-full bg-primary-fixed text-on-primary-fixed-variant font-caption-medium text-caption-medium">
                      {p.subscription?.plan.name ?? 'No plan'}
                    </span>
                  </div>
                  <span className="font-caption text-caption text-secondary">
                    {p.subscription
                      ? cadence(p.subscription.plan.interval)
                      : ''}
                  </span>
                </div>
                <p className="font-caption text-caption text-secondary mb-space-md">{`Current entitlements for ${p.me.company.name}`}</p>
                <ul className="flex flex-col gap-space-md">
                  {labels.length ? (
                    labels.map((label) => (
                      <li className="flex items-start gap-space-sm" key={label}>
                        <div className="w-5 h-5 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0 mt-0.5">
                          <span className="material-symbols-outlined text-[15px]">
                            {'check'}
                          </span>
                        </div>
                        <div className="flex flex-col">
                          <span className="font-body-medium text-body-medium text-on-surface">
                            {label}
                          </span>
                        </div>
                      </li>
                    ))
                  ) : (
                    <li>No paid plan features are active.</li>
                  )}
                </ul>
              </div>
              <div className="mt-space-xl pt-space-md flex items-center justify-between">
                <a
                  className="inline-flex items-center gap-1 font-body-medium text-body-medium text-primary hover:text-on-primary-fixed-variant group transition-colors"
                  href="/subscription"
                >
                  <span>{'Compare plans'}</span>
                  <span className="material-symbols-outlined text-[18px] transition-transform group-hover:translate-x-0.5">
                    {'arrow_forward'}
                  </span>
                </a>
                <span className="font-caption text-caption text-secondary">
                  {'Workspace entitlements'}
                </span>
              </div>
            </div>
            <div className="lg:col-span-7 bg-surface-container-lowest rounded-xl p-space-lg shadow-sm flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between pb-space-md mb-space-sm">
                  <div>
                    <h2 className="font-section-title text-section-title text-on-surface">
                      {'Recent invoices'}
                    </h2>
                    <p className="font-caption text-caption text-secondary mt-0.5">
                      {'Ledger of past billing receipts and pending items'}
                    </p>
                  </div>
                  <a
                    className="inline-flex items-center gap-0.5 font-body-medium text-body-medium text-primary hover:text-on-primary-fixed-variant group transition-colors"
                    href="/invoices"
                  >
                    <span>{'View all'}</span>
                    <span className="material-symbols-outlined text-[16px] transition-transform group-hover:translate-x-0.5">
                      {'arrow_forward'}
                    </span>
                  </a>
                </div>
                <div className="flex flex-col">
                  {p.invoices.length ? (
                    p.invoices.map((invoice) => (
                      <div
                        className="flex items-center justify-between py-space-sm hover:bg-surface-container-low/50 px-space-sm -mx-space-sm rounded-lg transition-colors"
                        key={invoice.id}
                      >
                        <div className="flex items-center gap-space-md min-w-0">
                          <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                            <span className="material-symbols-outlined text-[18px]">
                              {'receipt'}
                            </span>
                          </div>
                          <div className="flex flex-col min-w-0">
                            <span className="font-body-medium text-body-medium text-on-surface font-mono-data truncate">
                              {invoice.number ?? 'Unnumbered invoice'}
                            </span>
                            <span className="font-caption text-caption text-secondary">
                              {date(invoice.createdAt)}
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center gap-space-lg shrink-0">
                          <span className="font-body-medium text-body-medium text-on-surface tabular-nums">
                            {money(invoice.total, invoice.currency)}
                          </span>
                          <span
                            className={
                              'inline-flex items-center px-2.5 py-0.5 rounded-full text-caption-medium font-caption-medium bg-blue-50 text-blue-600 w-16 justify-center ' +
                              statusClasses(invoice.status)
                            }
                          >
                            {invoice.status}
                          </span>
                          <button
                            className="text-secondary hover:text-on-surface p-1 rounded transition-colors"
                            type="button"
                            onClick={() => p.openInvoice(invoice.id)}
                            aria-label={`View ${invoice.number ?? 'invoice'}`}
                          >
                            <span className="material-symbols-outlined text-[18px]">
                              {'visibility'}
                            </span>
                          </button>
                        </div>
                      </div>
                    ))
                  ) : (
                    <p className="p-5 text-secondary">No invoices yet.</p>
                  )}
                </div>
              </div>
              <div className="mt-space-md pt-space-xs flex items-center justify-between text-caption text-secondary">
                <span>{'Amounts shown in invoice currency'}</span>
                <span className="font-mono-data text-mono-data">
                  {'Billing ledger'}
                </span>
              </div>
            </div>
          </div>
          <div className="bg-surface-container-lowest rounded-xl p-space-lg shadow-sm">
            <div className="mb-space-md">
              <h2 className="font-section-title text-section-title text-on-surface">
                {'Quick actions'}
              </h2>
              <p className="font-caption text-caption text-secondary mt-0.5">
                {
                  'Common administrative workflows and subscription modifications'
                }
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-space-md">
              <button
                className="flex items-center justify-between p-space-md rounded-lg bg-surface-container-low hover:bg-surface-container transition-all group focus:outline-none text-left"
                type="button"
                onClick={() =>
                  window.location.assign(
                    p.subscription ? '/subscription' : '/plans',
                  )
                }
              >
                <div className="flex items-center gap-space-sm">
                  <div className="w-10 h-10 rounded-lg bg-surface-container-lowest flex items-center justify-center text-primary shadow-sm group-hover:scale-105 transition-transform">
                    <span className="material-symbols-outlined text-[20px]">
                      {'swap_horiz'}
                    </span>
                  </div>
                  <div className="flex flex-col">
                    <span className="font-body-medium text-body-medium text-on-surface">
                      {'Change plan'}
                    </span>
                    <span className="font-caption text-caption text-secondary">
                      {'Upgrade or downgrade tier'}
                    </span>
                  </div>
                </div>
                <span className="material-symbols-outlined text-secondary group-hover:text-primary transition-colors text-[20px]">
                  {'chevron_right'}
                </span>
              </button>
              <button
                className="flex items-center justify-between p-space-md rounded-lg bg-surface-container-low hover:bg-surface-container transition-all group focus:outline-none text-left"
                type="button"
                onClick={p.portal}
                disabled={p.busy || !p.subscription || !hasPortal(provider)}
              >
                <div className="flex items-center gap-space-sm">
                  <div className="w-10 h-10 rounded-lg bg-surface-container-lowest flex items-center justify-center text-primary shadow-sm group-hover:scale-105 transition-transform">
                    <span className="material-symbols-outlined text-[20px]">
                      {'account_balance'}
                    </span>
                  </div>
                  <div className="flex flex-col">
                    <span className="font-body-medium text-body-medium text-on-surface">
                      {'Manage billing'}
                    </span>
                    <span className="font-caption text-caption text-secondary">
                      {hasPortal(provider)
                        ? 'Stripe customer portal'
                        : 'No Paymob portal: manage the plan here'}
                    </span>
                  </div>
                </div>
                <span className="material-symbols-outlined text-secondary group-hover:text-primary transition-colors text-[20px]">
                  {'open_in_new'}
                </span>
              </button>
              <button
                className="flex items-center justify-between p-space-md rounded-lg bg-surface-container-low hover:bg-surface-container transition-all group focus:outline-none text-left"
                type="button"
                onClick={() => window.location.assign('/team')}
              >
                <div className="flex items-center gap-space-sm">
                  <div className="w-10 h-10 rounded-lg bg-surface-container-lowest flex items-center justify-center text-primary shadow-sm group-hover:scale-105 transition-transform">
                    <span className="material-symbols-outlined text-[20px]">
                      {'person_add'}
                    </span>
                  </div>
                  <div className="flex flex-col">
                    <span className="font-body-medium text-body-medium text-on-surface">
                      {'Invite team member'}
                    </span>
                    <span className="font-caption text-caption text-secondary">
                      {'Invite and manage seats'}
                    </span>
                  </div>
                </div>
                <span className="material-symbols-outlined text-secondary group-hover:text-primary transition-colors text-[20px]">
                  {'chevron_right'}
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </WorkspaceShell>
  );
}

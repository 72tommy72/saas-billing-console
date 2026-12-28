// Layout and utility classes follow the supplied Stitch admin overview screen.
import type { AdminMetrics, SubscriptionStatus } from '../../api/contracts';
import { PlatformShell } from '../../components/platform-shell';
import type { WorkspaceViewProps } from '../../components/workspace';
import { money } from '../billing/format';

const order: SubscriptionStatus[] = [
  'ACTIVE',
  'TRIALING',
  'PAST_DUE',
  'UNPAID',
  'CANCELED',
  'PAUSED',
  'INCOMPLETE',
  'INCOMPLETE_EXPIRED',
];
const barColor: Record<string, string> = {
  ACTIVE: 'bg-emerald-500',
  TRIALING: 'bg-primary-container',
  PAST_DUE: 'bg-amber-500',
  UNPAID: 'bg-red-500',
  CANCELED: 'bg-secondary',
  PAUSED: 'bg-slate-400',
  INCOMPLETE: 'bg-amber-300',
  INCOMPLETE_EXPIRED: 'bg-slate-300',
};
export function OverviewView(
  p: WorkspaceViewProps & { metrics: AdminMetrics; refresh: () => void },
) {
  const total = order.reduce(
    (sum, status) => sum + (p.metrics.subscriptionsByStatus[status] ?? 0),
    0,
  );
  const currencies = Object.entries(p.metrics.mrr);
  const healthy = total
    ? Math.round(
        ((p.metrics.subscriptionsByStatus.ACTIVE +
          p.metrics.subscriptionsByStatus.TRIALING) /
          total) *
          1000,
      ) / 10
    : 0;
  const generated = new Date(p.metrics.generatedAt).toLocaleString('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'UTC',
  });
  return (
    <PlatformShell {...p} active="overview">
      <div className="max-w-7xl mx-auto px-space-lg py-space-lg flex flex-col gap-space-lg">
        <div className="flex flex-col gap-space-md lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h1 className="font-page-title text-page-title text-on-surface">
              {'Admin overview'}
            </h1>
            <p className="font-body-dense text-body-dense text-on-surface-variant">
              {
                'Global metrics, multi-tenant subscription health, and automated operational alerts.'
              }
            </p>
          </div>
          <button
            type="button"
            className="inline-flex items-center gap-space-xs h-10 px-space-md rounded-lg bg-primary text-on-primary font-body-medium text-body-medium w-fit"
            onClick={p.refresh}
          >
            <span className="material-symbols-outlined text-[18px]">
              {'refresh'}
            </span>
            {'Refresh metrics'}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-space-md">
          {currencies.length ? (
            currencies.map(([currency, amount]) => (
              <section
                key={currency}
                className="bg-surface-container-lowest rounded-xl shadow-sm p-space-lg flex flex-col gap-space-xs"
              >
                <p className="font-caption text-caption text-on-surface-variant uppercase tracking-wider">
                  {`MRR (${currency.toUpperCase()})`}
                </p>
                <p className="font-display-title text-display-title text-on-surface font-mono-data">
                  {money(amount, currency)}
                </p>
                <p className="font-caption text-caption text-on-surface-variant">
                  {'From active and past-due subscriptions'}
                </p>
              </section>
            ))
          ) : (
            <section className="bg-surface-container-lowest rounded-xl shadow-sm p-space-lg">
              <p className="font-caption text-caption text-on-surface-variant uppercase tracking-wider">
                {'MRR'}
              </p>
              <p className="font-body-dense text-body-dense text-on-surface-variant">
                {'No active subscriptions yet.'}
              </p>
            </section>
          )}
          <section className="bg-surface-container-lowest rounded-xl shadow-sm p-space-lg flex flex-col gap-space-xs">
            <p className="font-caption text-caption text-on-surface-variant uppercase tracking-wider">
              {'Active companies'}
            </p>
            <p className="font-display-title text-display-title text-on-surface font-mono-data">
              {p.metrics.activeCompanies}
            </p>
            <p className="font-caption text-caption text-on-surface-variant">
              {'Tenants that are not deactivated'}
            </p>
          </section>
          <section className="bg-surface-container-lowest rounded-xl shadow-sm p-space-lg flex flex-col gap-space-xs">
            <p className="font-caption text-caption text-on-surface-variant uppercase tracking-wider">
              {'Failed webhooks (24h)'}
            </p>
            <p className="font-display-title text-display-title text-on-surface font-mono-data">
              {p.metrics.webhooks.failedLast24h}
            </p>
            <a
              className="font-caption-medium text-caption-medium text-primary hover:underline"
              href="/admin/webhooks?status=FAILED"
            >
              {`${p.metrics.webhooks.failedTotal} failed in total · View webhooks`}
            </a>
          </section>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-3 gap-space-lg items-start">
          <section className="xl:col-span-2 bg-surface-container-lowest rounded-xl shadow-sm p-space-lg flex flex-col gap-space-md">
            <div className="flex items-center justify-between gap-space-sm">
              <div>
                <h2 className="font-section-title text-section-title text-on-surface inline-flex items-center gap-space-xs">
                  {'Subscriptions by status'}
                  <span className="px-space-sm py-0.5 rounded-full bg-surface-container font-caption-medium text-caption-medium text-on-surface-variant">
                    {`${total} total`}
                  </span>
                </h2>
                <p className="font-caption text-caption text-on-surface-variant">
                  {'Breakdown across active billing lifecycle states.'}
                </p>
              </div>
              <span className="px-space-sm py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-caption-medium text-caption-medium whitespace-nowrap">
                {`${healthy}% healthy`}
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-surface-container overflow-hidden flex">
              {order.map((status) => {
                const value = p.metrics.subscriptionsByStatus[status] ?? 0;
                if (!value) return null;
                return (
                  <span
                    key={status}
                    className={barColor[status]}
                    style={{ width: `${total ? (value / total) * 100 : 0}%` }}
                  />
                );
              })}
            </div>
            <ul className="flex flex-col gap-space-sm">
              {order.map((status) => {
                const value = p.metrics.subscriptionsByStatus[status] ?? 0;
                return (
                  <li key={status} className="flex items-center gap-space-sm">
                    <span
                      className={`w-2 h-2 rounded-full ${barColor[status]}`}
                    />
                    <span className="font-body-medium text-body-medium text-on-surface w-32">
                      {status.replace(/_/g, ' ')}
                    </span>
                    <span className="flex-1 h-1.5 rounded-full bg-surface-container overflow-hidden">
                      <span
                        className={`block h-full ${barColor[status]}`}
                        style={{
                          width: `${total ? (value / total) * 100 : 0}%`,
                        }}
                      />
                    </span>
                    <span className="font-mono-data text-mono-data text-on-surface w-10 text-right">
                      {value}
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
          <section className="bg-surface-container-lowest rounded-xl shadow-sm p-space-lg flex flex-col gap-space-sm">
            <h2 className="font-section-title text-section-title text-on-surface">
              {'Needs attention'}
            </h2>
            <div className="rounded-lg bg-error-container/50 px-space-md py-space-sm">
              <p className="font-body-medium text-body-medium text-on-error-container">
                {`${p.metrics.webhooks.failedTotal} webhook ${p.metrics.webhooks.failedTotal === 1 ? 'event' : 'events'} failed`}
              </p>
              <a
                className="font-caption-medium text-caption-medium text-primary hover:underline"
                href="/admin/webhooks?status=FAILED"
              >
                {'Open the webhook console'}
              </a>
            </div>
            <div className="rounded-lg bg-surface-container-low px-space-md py-space-sm">
              <p className="font-body-medium text-body-medium text-on-surface">
                {`${p.metrics.webhooks.stuckPending} ${p.metrics.webhooks.stuckPending === 1 ? 'webhook' : 'webhooks'} stuck pending`}
              </p>
              <p className="font-caption text-caption text-on-surface-variant">
                {
                  'Pending past the processing lock; safe to retry from the console.'
                }
              </p>
            </div>
            <div className="rounded-lg bg-surface-container-low px-space-md py-space-sm">
              <p className="font-body-medium text-body-medium text-on-surface">
                {p.metrics.companiesWithDuplicateSubscriptions.length
                  ? `${p.metrics.companiesWithDuplicateSubscriptions.length} companies with duplicate live subscriptions`
                  : 'No duplicate live subscriptions'}
              </p>
              <a
                className="font-caption-medium text-caption-medium text-primary hover:underline"
                href="/admin/reconciliation"
              >
                {'Run reconciliation'}
              </a>
            </div>
            <div className="rounded-lg bg-surface-container-low px-space-md py-space-sm">
              <p className="font-body-medium text-body-medium text-on-surface">
                {'Last reconciliation'}
              </p>
              <p className="font-caption text-caption text-on-surface-variant">
                {p.metrics.lastReconciliation
                  ? `${new Date(p.metrics.lastReconciliation.at).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' })} · ${p.metrics.lastReconciliation.trigger}`
                  : 'Never run'}
              </p>
            </div>
          </section>
        </div>
        <p className="font-caption text-caption text-on-surface-variant">
          {`Generated ${generated} UTC · figures come from the local database, not a cached dashboard.`}
        </p>
      </div>
    </PlatformShell>
  );
}

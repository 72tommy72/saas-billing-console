// Layout and utility classes follow the supplied Stitch reconciliation screen.
import type { AdminMetrics, ReconciliationReport } from '../../api/contracts';
import { PlatformShell } from '../../components/platform-shell';
import type { WorkspaceViewProps } from '../../components/workspace';

interface Props extends WorkspaceViewProps {
  lastRun: AdminMetrics['lastReconciliation'];
  report: ReconciliationReport | null;
  busy: boolean;
  error: string;
  max: string;
  setMax: (value: string) => void;
  run: () => void;
}
function when(value?: string | null) {
  return value
    ? new Date(value).toLocaleString('en-US', {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: 'UTC',
      })
    : 'Never run';
}
export function ReconciliationView(p: Props) {
  const stats = p.report
    ? [
        ['Checked', p.report.checked],
        ['Created', p.report.created],
        ['Updated', p.report.updated],
        ['Unchanged', p.report.unchanged],
        ['Skipped', p.report.skipped.length],
        ['Errors', p.report.errors.length],
      ]
    : [];
  return (
    <PlatformShell {...p} active="reconciliation">
      <div className="max-w-7xl mx-auto px-space-lg py-space-lg flex flex-col gap-space-lg">
        <div>
          <nav className="flex items-center gap-space-xs font-caption text-caption text-on-surface-variant uppercase tracking-wider">
            <span>{'Ledger governance'}</span>
            <span className="material-symbols-outlined text-[14px]">
              {'chevron_right'}
            </span>
            <span className="text-primary normal-case tracking-normal">
              {'Integrity engine'}
            </span>
          </nav>
          <h1 className="font-page-title text-page-title text-on-surface mt-space-xs">
            {'Stripe reconciliation'}
          </h1>
          <p className="font-body-dense text-body-dense text-on-surface-variant">
            {
              'Re-syncs every Stripe subscription with the local database and reports differences. Safe to run at any time.'
            }
          </p>
        </div>
        <section className="bg-surface-container-lowest rounded-xl shadow-sm p-space-lg flex flex-col gap-space-md">
          <div className="flex flex-col gap-space-sm lg:flex-row lg:items-center lg:justify-between">
            <h2 className="font-section-title text-section-title text-on-surface">
              {'Manual reconciliation trigger'}
            </h2>
            <span className="font-caption text-caption text-on-surface-variant">
              {`Last run: ${when(p.lastRun?.at)}${p.lastRun ? ` · ${p.lastRun.trigger}` : ''}`}
            </span>
          </div>
          <div className="flex flex-col gap-space-sm lg:flex-row lg:items-end">
            <label className="flex flex-col gap-space-xs">
              <span className="font-caption text-caption text-on-surface-variant">
                {'Max subscriptions to inspect'}
              </span>
              <input
                className="h-10 w-40 px-space-sm rounded-lg bg-surface-container-low border border-surface-container-highest font-mono-data text-body-dense outline-none focus:border-primary"
                inputMode="numeric"
                value={p.max}
                onChange={(event) => p.setMax(event.target.value)}
                aria-label="Max subscriptions"
              />
            </label>
            <button
              type="button"
              className="h-10 px-space-lg rounded-lg bg-primary text-on-primary font-body-medium text-body-medium inline-flex items-center gap-space-xs disabled:opacity-60"
              onClick={p.run}
              disabled={p.busy}
            >
              <span className="material-symbols-outlined text-[18px]">
                {'sync'}
              </span>
              {p.busy ? 'Running…' : 'Run reconciliation'}
            </button>
          </div>
          {p.error && (
            <p
              role="alert"
              className="rounded-lg bg-error-container text-on-error-container px-space-md py-space-sm font-body-dense text-body-dense"
            >
              {p.error}
            </p>
          )}
          {p.report && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-space-sm">
                {stats.map(([label, value]) => (
                  <div
                    key={label}
                    className="rounded-lg bg-surface-container-low px-space-md py-space-sm"
                  >
                    <p className="font-caption text-caption text-on-surface-variant uppercase tracking-wider">
                      {label}
                    </p>
                    <p className="font-section-title text-section-title text-on-surface font-mono-data">
                      {value}
                    </p>
                  </div>
                ))}
              </div>
              <p className="font-caption text-caption text-on-surface-variant">
                {`Started ${when(p.report.startedAt)} · finished ${when(p.report.finishedAt)}${p.report.truncated ? ' · batch limit reached' : ''}`}
              </p>
              {p.report.skipped.length > 0 && (
                <div className="rounded-lg bg-surface-container-low p-space-md">
                  <p className="font-body-medium text-body-medium text-on-surface mb-space-xs">
                    {'Skipped subscriptions'}
                  </p>
                  <ul className="flex flex-col gap-space-xs">
                    {p.report.skipped.map((entry) => (
                      <li
                        key={entry.stripeSubscriptionId}
                        className="font-caption text-caption text-on-surface-variant"
                      >
                        <span className="font-mono-data text-[12px] text-on-surface">
                          {entry.stripeSubscriptionId}
                        </span>
                        {` — ${entry.reason}`}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {p.report.errors.length > 0 && (
                <div className="rounded-lg bg-error-container/60 p-space-md">
                  <p className="font-body-medium text-body-medium text-on-error-container mb-space-xs">
                    {'Errors'}
                  </p>
                  <ul className="flex flex-col gap-space-xs">
                    {p.report.errors.map((entry) => (
                      <li
                        key={entry.stripeSubscriptionId}
                        className="font-caption text-caption text-on-error-container"
                      >
                        <span className="font-mono-data text-[12px]">
                          {entry.stripeSubscriptionId}
                        </span>
                        {` — ${entry.error}`}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {p.report.missingInStripe.length > 0 && (
                <div className="rounded-lg bg-amber-50 p-space-md">
                  <p className="font-body-medium text-body-medium text-amber-900 mb-space-xs">
                    {`${p.report.missingInStripe.length} local subscriptions Stripe did not return`}
                  </p>
                  <ul className="flex flex-col gap-space-xs">
                    {p.report.missingInStripe.map((id) => (
                      <li
                        key={id}
                        className="font-mono-data text-[12px] text-amber-900"
                      >
                        {id}
                      </li>
                    ))}
                  </ul>
                  <p className="font-caption text-caption text-amber-900/80 mt-space-xs">
                    {
                      'Verify in Stripe before changing anything: a local row Stripe never returns may be a stale test object.'
                    }
                  </p>
                </div>
              )}
            </>
          )}
        </section>
        <p className="font-caption text-caption text-on-surface-variant">
          {
            'Each run writes a billing.reconciliation_run audit row with the same summary. In the local simulator Stripe is simulated, so the report reflects the simulated catalogue.'
          }
        </p>
      </div>
    </PlatformShell>
  );
}

// Layout and utility classes follow the supplied Stitch Payments screen.
import type { PaymentRow, PaymentStatus } from '../../api/contracts';
import { RecordCards } from '../../components/record-cards';
import { providerName, useProvider } from '../../components/use-provider';
import { WorkspaceShell } from '../../components/workspace-shell';
import type { WorkspaceViewProps } from '../../components/workspace';
import { date, money, statusClasses } from '../billing/format';

interface Props extends WorkspaceViewProps {
  payments: PaymentRow[];
  status?: PaymentStatus;
  setStatus: (value?: PaymentStatus) => void;
  search: string;
  setSearch: (value: string) => void;
  busy: boolean;
  more: boolean;
  loadMore: () => void;
  exportCsv: () => void;
  error: string;
}
const filters: { value?: PaymentStatus; label: string }[] = [
  { value: undefined, label: 'All' },
  { value: 'SUCCEEDED', label: 'Succeeded' },
  { value: 'PENDING', label: 'Pending' },
  { value: 'FAILED', label: 'Failed' },
  { value: 'PARTIALLY_REFUNDED', label: 'Partially refunded' },
  { value: 'REFUNDED', label: 'Refunded' },
];
function statusChip(status: PaymentStatus) {
  return (
    <span
      className={`inline-flex items-center gap-1 px-space-sm py-0.5 rounded-full font-caption-medium text-caption-medium whitespace-nowrap ${statusClasses(status)}`}
    >
      <span className="w-1.5 h-1.5 rounded-full bg-current" />
      {status.replace(/_/g, ' ')}
    </span>
  );
}
export function PaymentsView(p: Props) {
  const provider = useProvider();
  const gateway = providerName(provider);
  const mode = provider
    ? provider.mode === 'live'
      ? 'Live'
      : `${provider.mode === 'test' ? 'Test' : 'Unverified'} mode`
    : '';
  const counts = new Map<string, number>();
  for (const row of p.payments)
    counts.set(row.status, (counts.get(row.status) ?? 0) + 1);
  return (
    <WorkspaceShell {...p} active="payments">
      <div className="max-w-7xl mx-auto px-space-lg py-space-lg flex flex-col gap-space-lg">
        <div className="bg-surface-container-lowest rounded-xl shadow-sm p-space-md flex flex-col gap-space-sm sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-space-sm">
            <span className="w-9 h-9 rounded-lg bg-secondary-container text-primary flex items-center justify-center">
              <span className="material-symbols-outlined text-[20px]">
                {'sync_alt'}
              </span>
            </span>
            <div>
              <p className="font-body-medium text-body-medium text-on-surface inline-flex items-center gap-space-xs">
                {`${gateway} Gateway`}
                <span className="px-space-sm py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-caption-medium text-caption-medium">
                  {p.demo ? 'Simulated' : mode}
                </span>
              </p>
              <p className="font-caption text-caption text-on-surface-variant">
                {provider?.note ??
                  'Payments are recorded from verified provider events; nothing is captured from this console.'}
              </p>
            </div>
          </div>
        </div>
        <div className="flex flex-col gap-space-md lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h1 className="font-page-title text-page-title text-on-surface">
              {'Payments'}
            </h1>
            <p className="font-body-dense text-body-dense text-on-surface-variant">
              {`Audit and reconcile recurring capture attempts for ${p.me.company.name.replace(/\.$/, '')}.`}
            </p>
          </div>
          <div className="flex items-center gap-space-sm">
            <button
              type="button"
              className="inline-flex items-center gap-space-xs h-10 px-space-md rounded-lg bg-surface-container-lowest border border-surface-container-highest font-body-medium text-body-medium text-on-surface hover:bg-surface-container transition-colors"
              onClick={p.exportCsv}
            >
              <span className="material-symbols-outlined text-[18px]">
                {'download'}
              </span>
              {'Export CSV'}
            </button>
          </div>
        </div>

        <div className="bg-surface-container-lowest rounded-xl shadow-sm p-space-md flex flex-col gap-space-sm lg:flex-row lg:items-center lg:justify-between">
          <label className="flex items-center gap-space-xs px-space-sm py-space-sm rounded-lg bg-surface-container-low flex-1">
            <span className="material-symbols-outlined text-secondary text-[18px]">
              {'search'}
            </span>
            <input
              className="bg-transparent outline-none font-body-dense text-body-dense w-full"
              placeholder="Search payment id, invoice number..."
              aria-label="Search payments"
              value={p.search}
              onChange={(event) => p.setSearch(event.target.value)}
            />
          </label>
          <div
            className="flex items-center gap-space-xs overflow-x-auto"
            role="group"
            aria-label="Payment status"
          >
            {filters.map((entry) => {
              const active = p.status === entry.value;
              const count = entry.value
                ? (counts.get(entry.value) ?? 0)
                : p.payments.length;
              return (
                <button
                  key={entry.label}
                  type="button"
                  aria-pressed={active}
                  className={
                    'px-space-sm py-1.5 rounded-lg font-caption-medium text-caption-medium whitespace-nowrap transition-colors ' +
                    (active
                      ? 'bg-primary text-on-primary'
                      : 'bg-surface-container text-on-surface-variant hover:bg-surface-container-high')
                  }
                  onClick={() => p.setStatus(entry.value)}
                >
                  {`${entry.label} (${count})`}
                </button>
              );
            })}
          </div>
        </div>

        {p.error && (
          <p
            role="alert"
            className="rounded-lg bg-error-container text-on-error-container px-space-md py-space-sm font-body-dense text-body-dense"
          >
            {p.error}
          </p>
        )}

        <section className="bg-surface-container-lowest rounded-xl shadow-sm overflow-hidden">
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left font-body-dense text-body-dense">
              <thead>
                <tr className="bg-surface-container-low text-on-surface-variant font-table-header text-table-header uppercase">
                  <th className="py-space-sm px-space-lg">{'Date & time'}</th>
                  <th className="py-space-sm px-space-md text-right">
                    {'Amount'}
                  </th>
                  <th className="py-space-sm px-space-md text-right">
                    {'Refunded'}
                  </th>
                  <th className="py-space-sm px-space-md">{'Status'}</th>
                  <th className="py-space-sm px-space-md">{'Invoice'}</th>
                  <th className="py-space-sm px-space-lg">{'Details'}</th>
                </tr>
              </thead>
              <tbody>
                {p.payments.map((row) => (
                  <tr
                    key={row.id}
                    className="border-t border-surface-container-highest/60"
                  >
                    <td className="py-space-md px-space-lg whitespace-nowrap text-on-surface">
                      {date(row.paidAt ?? row.createdAt)}
                    </td>
                    <td className="py-space-md px-space-md text-right font-mono-data tabular-nums text-on-surface whitespace-nowrap">
                      {money(row.amount, row.currency)}
                    </td>
                    <td
                      className={`py-space-md px-space-md text-right font-mono-data tabular-nums whitespace-nowrap ${row.amountRefunded ? 'text-tertiary' : 'text-on-surface-variant'}`}
                    >
                      {row.amountRefunded
                        ? money(row.amountRefunded, row.currency)
                        : '—'}
                    </td>
                    <td className="py-space-md px-space-md">
                      {statusChip(row.status)}
                    </td>
                    <td className="py-space-md px-space-md whitespace-nowrap">
                      {row.invoice ? (
                        <a
                          className="inline-flex items-center gap-1 font-mono-data text-primary hover:underline"
                          href={`/invoices/${row.invoice.id}`}
                        >
                          {row.invoice.number ?? 'Invoice'}
                          <span className="material-symbols-outlined text-[14px]">
                            {'open_in_new'}
                          </span>
                        </a>
                      ) : (
                        <span className="text-on-surface-variant">{'—'}</span>
                      )}
                    </td>
                    <td className="py-space-md px-space-lg text-on-surface-variant">
                      {row.failureMessage ? (
                        <span className="text-error">{row.failureMessage}</span>
                      ) : (
                        'Linked to invoice'
                      )}
                    </td>
                  </tr>
                ))}
                {!p.payments.length && (
                  <tr>
                    <td
                      colSpan={6}
                      className="p-6 text-center text-on-surface-variant"
                    >
                      {'No payments match this filter.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <RecordCards
            label="Payment records"
            empty="No payments match this filter."
            rows={p.payments.map((row) => ({
              id: row.id,
              fields: [
                { label: 'Date', value: date(row.paidAt ?? row.createdAt) },
                { label: 'Amount', value: money(row.amount, row.currency) },
                {
                  label: 'Refunded',
                  value: row.amountRefunded
                    ? money(row.amountRefunded, row.currency)
                    : '—',
                },
                { label: 'Status', value: statusChip(row.status) },
                {
                  label: 'Invoice',
                  value: row.invoice ? (
                    <a
                      className="text-primary underline"
                      href={`/invoices/${row.invoice.id}`}
                    >
                      {row.invoice.number ?? 'Invoice'}
                    </a>
                  ) : (
                    '—'
                  ),
                },
                {
                  label: 'Details',
                  value: row.failureMessage ?? 'Linked to invoice',
                  multiline: true,
                },
              ],
            }))}
          />
          <div className="px-space-lg py-space-md flex flex-col gap-space-sm sm:flex-row sm:items-center sm:justify-between border-t border-surface-container-highest/60">
            <p className="font-caption text-caption text-on-surface-variant">
              {`Showing ${p.payments.length} ${p.payments.length === 1 ? 'payment' : 'payments'} loaded · Sorted by date (latest first)`}
            </p>
            {p.more && (
              <button
                type="button"
                className="inline-flex items-center gap-space-xs h-9 px-space-md rounded-lg bg-surface-container-low font-body-medium text-body-medium text-on-surface hover:bg-surface-container disabled:opacity-60"
                onClick={p.loadMore}
                disabled={p.busy}
              >
                <span className="material-symbols-outlined text-[18px]">
                  {'expand_more'}
                </span>
                {p.busy ? 'Loading…' : 'Load more'}
              </button>
            )}
          </div>
        </section>
        <p className="font-caption text-caption text-on-surface-variant inline-flex items-center gap-space-xs">
          <span className="material-symbols-outlined text-[16px]">
            {'info'}
          </span>
          {provider?.provider === 'paymob'
            ? 'Payments are recorded from verified Paymob callbacks. Refunds and retries are made in the Paymob dashboard.'
            : 'Payments are recorded automatically from Stripe. Refunds and retries happen in the Stripe dashboard.'}
        </p>
      </div>
    </WorkspaceShell>
  );
}

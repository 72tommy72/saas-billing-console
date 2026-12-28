// Layout and utility classes follow the supplied Stitch screen.
import type { WorkspaceViewProps } from '../../components/workspace';
import { HorizontalScroll } from '../../components/horizontal-scroll';
import { WorkspaceShell } from '../../components/workspace-shell';
import type { Invoice, InvoiceStatus } from '../../api/contracts';
import { money, date, period, statusClasses } from './format';
interface Props extends WorkspaceViewProps {
  invoices: Invoice[];
  status?: InvoiceStatus;
  setStatus: (status?: InvoiceStatus) => void;
  search: string;
  setSearch: (value: string) => void;
  more: boolean;
  loadMore: () => void;
  busy: boolean;
  filtered: boolean;
  year: number | null;
  toggleYear: () => void;
  exportCsv: () => void;
  open: (id: string) => void;
  download: (invoice: Invoice) => void;
  canDownload: (invoice: Invoice) => boolean;
  external: (invoice: Invoice) => void;
  error: string;
}
export function InvoiceListView(p: Props) {
  return (
    <WorkspaceShell {...p} active="invoices">
      <div className="max-w-7xl mx-auto px-space-lg py-space-lg">
        <div className="flex flex-col w-full gap-space-xl">
          {p.error && (
            <p
              role="alert"
              className="rounded-lg p-3 bg-error-container text-error"
            >
              {p.error}
            </p>
          )}
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-space-md">
            <div className="flex flex-col gap-space-xs">
              <div className="flex items-center gap-space-xs">
                <span className="font-caption text-caption text-on-surface-variant uppercase tracking-wider">
                  {'Financial Records'}
                </span>
                <span className="w-1 h-1 rounded-full bg-outline-variant"></span>
                <span className="font-mono-data text-mono-data text-primary">
                  {p.me.company.name}
                </span>
              </div>
              <h1 className="font-page-title text-page-title text-on-surface tracking-tight">
                {'Invoices'}
              </h1>
              <p className="font-body-dense text-body-dense text-secondary">
                {'View and download your workspace invoices.'}
              </p>
            </div>
            <div className="flex items-center gap-space-sm self-start md:self-auto">
              <button
                className="h-10 px-4 rounded-lg bg-surface-container-lowest text-on-surface shadow-sm hover:bg-surface-container-low transition-colors flex items-center gap-space-xs font-body-medium text-body-medium"
                type="button"
                onClick={p.toggleYear}
                aria-pressed={!!p.year}
              >
                <span className="material-symbols-outlined text-[18px] text-secondary">
                  {'calendar_today'}
                </span>
                <span>
                  {p.year ? `${p.year} fiscal year` : 'All fiscal years'}
                </span>
              </button>
              <button
                className="h-10 px-4 rounded-lg bg-surface-container-lowest text-on-surface shadow-sm hover:bg-surface-container-low transition-colors flex items-center gap-space-xs font-body-medium text-body-medium"
                type="button"
                onClick={p.exportCsv}
                disabled={!p.invoices.length}
              >
                <span className="material-symbols-outlined text-[18px] text-secondary">
                  {'file_download'}
                </span>
                <span>{'Export CSV'}</span>
              </button>
            </div>
          </div>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-space-md bg-surface-container-lowest p-space-xs rounded-xl shadow-sm">
            <HorizontalScroll
              id="invoice-tabs"
              label="invoice status filters"
              alignControls="center"
              contentClassName="flex items-center gap-1 p-1 flex-nowrap whitespace-nowrap"
            >
              <button
                type="button"
                onClick={() => p.setStatus(undefined)}
                aria-pressed={p.status === undefined}
                className={
                  'px-space-md py-1.5 rounded-lg font-body-medium text-body-medium shrink-0 transition-colors ' +
                  (p.status === undefined
                    ? 'bg-primary text-on-primary'
                    : 'text-secondary hover:bg-surface-container-high')
                }
              >
                <span>{'All'}</span>
              </button>
              <button
                type="button"
                onClick={() => p.setStatus('PAID')}
                aria-pressed={p.status === 'PAID'}
                className={
                  'px-space-md py-1.5 rounded-lg font-body-medium text-body-medium shrink-0 transition-colors ' +
                  (p.status === 'PAID'
                    ? 'bg-primary text-on-primary'
                    : 'text-secondary hover:bg-surface-container-high')
                }
              >
                <span>{'Paid'}</span>
              </button>
              <button
                type="button"
                onClick={() => p.setStatus('OPEN')}
                aria-pressed={p.status === 'OPEN'}
                className={
                  'px-space-md py-1.5 rounded-lg font-body-medium text-body-medium shrink-0 transition-colors ' +
                  (p.status === 'OPEN'
                    ? 'bg-primary text-on-primary'
                    : 'text-secondary hover:bg-surface-container-high')
                }
              >
                <span>{'Open'}</span>
              </button>
              <button
                type="button"
                onClick={() => p.setStatus('VOID')}
                aria-pressed={p.status === 'VOID'}
                className={
                  'px-space-md py-1.5 rounded-lg font-body-medium text-body-medium shrink-0 transition-colors ' +
                  (p.status === 'VOID'
                    ? 'bg-primary text-on-primary'
                    : 'text-secondary hover:bg-surface-container-high')
                }
              >
                <span>{'Void'}</span>
              </button>
              <button
                type="button"
                onClick={() => p.setStatus('UNCOLLECTIBLE')}
                aria-pressed={p.status === 'UNCOLLECTIBLE'}
                className={
                  'px-space-md py-1.5 rounded-lg font-body-medium text-body-medium shrink-0 transition-colors ' +
                  (p.status === 'UNCOLLECTIBLE'
                    ? 'bg-primary text-on-primary'
                    : 'text-secondary hover:bg-surface-container-high')
                }
              >
                <span>{'Uncollectible'}</span>
              </button>
            </HorizontalScroll>
            <div className="relative min-w-[240px] px-2 py-1">
              <span className="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-outline text-[18px]">
                {'search'}
              </span>
              <input
                className="w-full h-9 pl-9 pr-space-md rounded-lg bg-surface-container-low font-body-dense text-body-dense text-on-surface placeholder:text-outline outline-none focus:bg-surface-container-lowest transition-colors"
                type="text"
                aria-label="Search loaded invoices"
                value={p.search}
                onChange={(e) => p.setSearch(e.target.value)}
                placeholder="Search loaded invoices"
              />
            </div>
          </div>
          {(p.invoices.length > 0 || p.more) && (
            <div className="bg-surface-container-lowest rounded-xl shadow-sm overflow-hidden flex flex-col">
              <div className="h-1 w-full bg-gradient-to-r from-primary via-primary-container to-secondary-container"></div>
              <HorizontalScroll label="invoice columns">
                <table
                  className="w-full text-left border-collapse responsive-invoice-table"
                  id="invoices-table"
                >
                  <thead>
                    <tr className="bg-surface-container-low text-secondary font-table-header text-table-header uppercase">
                      <th className="py-space-md px-space-lg">
                        {'Invoice number'}
                      </th>
                      <th className="py-space-md px-space-md">{'Date'}</th>
                      <th className="py-space-md px-space-md">
                        {'Billing period'}
                      </th>
                      <th className="py-space-md px-space-md text-right">
                        {'Total'}
                      </th>
                      <th className="py-space-md px-space-md text-right">
                        {'Amount due'}
                      </th>
                      <th className="py-space-md px-space-md text-center">
                        {'Status'}
                      </th>
                      <th className="py-space-md px-space-lg text-right">
                        {'Actions'}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y-0 text-on-surface">
                    {p.invoices.map((invoice) => (
                      <tr
                        className="hover:bg-surface-container-low/60 transition-colors group"
                        key={invoice.id}
                      >
                        <td className="py-3.5 px-space-lg font-mono-data text-mono-data text-primary font-semibold">
                          <div className="flex items-center gap-space-xs">
                            <span className="material-symbols-outlined text-[16px] text-tertiary">
                              {'description'}
                            </span>
                            <a
                              className="whitespace-nowrap hover:underline"
                              href={`/invoices/${encodeURIComponent(invoice.id)}`}
                            >
                              {invoice.number ?? 'Unnumbered invoice'}
                            </a>
                          </div>
                        </td>
                        <td className="py-3.5 px-space-md font-body-dense text-body-dense text-on-surface whitespace-nowrap">
                          {date(invoice.createdAt)}
                        </td>
                        <td className="py-3.5 px-space-md font-body-dense text-body-dense text-secondary whitespace-nowrap">
                          {period(invoice.periodStart, invoice.periodEnd)}
                        </td>
                        <td className="py-3.5 px-space-md font-mono-data text-mono-data text-right font-medium text-on-surface whitespace-nowrap">
                          {money(invoice.total, invoice.currency)}
                        </td>
                        <td className="py-3.5 px-space-md font-mono-data text-mono-data text-right font-semibold text-tertiary whitespace-nowrap">
                          {money(invoice.amountDue, invoice.currency)}
                        </td>
                        <td className="py-3.5 px-space-md text-center whitespace-nowrap">
                          <span
                            className={
                              'inline-flex items-center px-2.5 py-0.5 rounded-full font-caption-medium text-caption-medium ' +
                              statusClasses(invoice.status)
                            }
                          >
                            {invoice.status}
                          </span>
                        </td>
                        <td className="py-3.5 px-space-lg text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1 opacity-90 group-hover:opacity-100 transition-opacity">
                            <button
                              className="w-8 h-8 rounded-lg flex items-center justify-center text-secondary hover:text-primary hover:bg-surface-container transition-colors"
                              title="View Details"
                              aria-label={`View ${invoice.number ?? 'invoice'}`}
                              type="button"
                              onClick={() => p.open(invoice.id)}
                            >
                              <span className="material-symbols-outlined text-[18px]">
                                {'visibility'}
                              </span>
                            </button>
                            <button
                              className="w-8 h-8 rounded-lg flex items-center justify-center text-secondary hover:text-primary hover:bg-surface-container transition-colors"
                              title="Download PDF"
                              type="button"
                              onClick={() => p.download(invoice)}
                              disabled={!p.canDownload(invoice)}
                            >
                              <span className="material-symbols-outlined text-[18px]">
                                {'download'}
                              </span>
                            </button>
                            <button
                              className="w-8 h-8 rounded-lg flex items-center justify-center text-secondary hover:text-primary hover:bg-surface-container transition-colors"
                              title="Open Hosted Invoice"
                              type="button"
                              onClick={() => p.external(invoice)}
                              disabled={!invoice.hostedInvoiceUrl}
                            >
                              <span className="material-symbols-outlined text-[18px]">
                                {'open_in_new'}
                              </span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </HorizontalScroll>
              <div className="p-space-lg bg-surface-container-low/30 flex flex-col items-center justify-center gap-space-xs">
                {p.more && (
                  <button
                    className="h-10 px-space-lg rounded-lg bg-surface-container-lowest text-on-surface shadow-sm hover:bg-surface-container hover:shadow transition-all flex items-center gap-space-xs font-body-medium text-body-medium"
                    id="load-more-btn"
                    type="button"
                    onClick={p.loadMore}
                    disabled={p.busy}
                  >
                    <span className="material-symbols-outlined text-[18px] text-secondary">
                      {'expand_more'}
                    </span>
                    <span>{'Load more invoices'}</span>
                  </button>
                )}
                <span className="font-caption text-caption text-secondary">{`${p.invoices.length} invoices shown${p.more ? ' · more available' : ''}`}</span>
              </div>
            </div>
          )}
          {!!p.invoices.length && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-space-md">
              <div className="bg-surface-container-lowest rounded-xl p-space-md shadow-sm flex items-start gap-space-md">
                <div className="w-10 h-10 rounded-lg bg-surface-container-high text-primary flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[20px]">
                    {'credit_card'}
                  </span>
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="font-card-title text-card-title text-on-surface">
                    {'Default Payment Method'}
                  </span>
                  <span className="font-body-dense text-body-dense text-secondary truncate">
                    {'Managed in Stripe'}
                  </span>
                  <a
                    className="font-caption-medium text-caption-medium text-primary hover:underline mt-1"
                    href="/subscription"
                  >
                    {'Manage payment methods →'}
                  </a>
                </div>
              </div>
              <div className="bg-surface-container-lowest rounded-xl p-space-md shadow-sm flex items-start gap-space-md">
                <div className="w-10 h-10 rounded-lg bg-surface-container-high text-primary flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[20px]">
                    {'mail'}
                  </span>
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="font-card-title text-card-title text-on-surface">
                    {'Billing Email Recipient'}
                  </span>
                  <span className="font-body-dense text-body-dense text-secondary truncate">
                    {p.me.company.email}
                  </span>
                </div>
              </div>
            </div>
          )}
          {!p.invoices.length && !p.busy && (
            <div className="flex flex-col gap-space-sm pt-space-md">
              <div className="bg-surface-container-lowest rounded-xl p-10 shadow-sm flex flex-col items-center justify-center text-center">
                <div className="relative w-20 h-20 rounded-full bg-surface-container-high flex items-center justify-center mb-space-md">
                  <svg
                    className="w-10 h-10 text-primary"
                    fill="none"
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="1.75"
                    viewBox="0 0 24 24"
                  >
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                    <polyline points="14 2 14 8 20 8"></polyline>
                    <line x1="16" x2="8" y1="13" y2="13"></line>
                    <line x1="16" x2="8" y1="17" y2="17"></line>
                    <line x1="10" x2="8" y1="9" y2="9"></line>
                  </svg>
                  <span className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-primary-container text-on-primary flex items-center justify-center text-[12px] shadow-sm">
                    <span className="material-symbols-outlined text-[14px]">
                      {'search_off'}
                    </span>
                  </span>
                </div>
                <h3 className="font-section-title text-section-title text-on-surface mb-space-xs font-semibold">
                  {p.filtered ? 'No matching invoices' : 'No invoices yet'}
                </h3>
                <p className="font-body-dense text-body-dense text-secondary max-w-sm mb-space-lg">
                  {p.filtered
                    ? 'Change the filter or search the next page.'
                    : 'Invoices appear here after Stripe publishes them.'}
                </p>
                <div className="flex items-center gap-space-sm">
                  <button
                    className="h-10 px-space-lg rounded-lg bg-primary-container text-on-primary hover:bg-primary transition-colors font-body-medium text-body-medium shadow-sm"
                    type="button"
                    onClick={() => window.location.assign('/plans')}
                  >
                    {' Explore Subscription Plans '}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </WorkspaceShell>
  );
}

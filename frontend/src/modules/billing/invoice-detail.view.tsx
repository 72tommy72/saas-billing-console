// Layout and utility classes follow the supplied Stitch screen.
import type { WorkspaceViewProps } from '../../components/workspace';
import { HorizontalScroll } from '../../components/horizontal-scroll';
import { providerName, useProvider } from '../../components/use-provider';
import { WorkspaceShell } from '../../components/workspace-shell';
import type { InvoiceDetail } from '../../api/contracts';
import { money, date, period, statusClasses } from './format';
import { BreakdownCards, LinkedPaymentCards } from './invoice-detail.cards';
interface Props extends WorkspaceViewProps {
  invoice: InvoiceDetail;
  download: () => void;
  canDownload: boolean;
  openHosted: () => void;
  portal: () => void;
  notice: string;
}
export function InvoiceDetailView(p: Props) {
  const gateway = providerName(useProvider());
  return (
    <WorkspaceShell {...p} active="invoices">
      <div className="max-w-7xl mx-auto px-space-lg py-space-lg">
        <div className="flex flex-col w-full gap-space-lg">
          {p.notice && (
            <p role="status" className="rounded-lg p-3 bg-secondary-container">
              {p.notice}
            </p>
          )}
          <nav className="flex items-center gap-space-xs font-body-dense text-body-dense text-on-surface-variant">
            <a
              className="hover:text-primary transition-colors flex items-center gap-1"
              href="/invoices"
            >
              <span className="material-symbols-outlined text-[16px]">
                {'receipt_long'}
              </span>
              <span>{'Invoices'}</span>
            </a>
            <span className="material-symbols-outlined text-outline-variant text-[16px]">
              {'chevron_right'}
            </span>
            <span className="font-body-medium text-body-medium text-on-surface">
              {p.invoice.number ?? 'Invoice'}
            </span>
          </nav>
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-space-md">
            <div className="flex items-center gap-space-md">
              <h1 className="font-page-title text-page-title text-on-surface tracking-tight">
                {p.invoice.number ?? 'Invoice'}
              </h1>
              <span
                className={
                  'inline-flex items-center gap-1.5 px-space-sm py-0.5 rounded-full font-caption-medium text-caption-medium ' +
                  statusClasses(p.invoice.status)
                }
              >
                {p.invoice.status}
                <span className="w-1.5 h-1.5 rounded-full bg-tertiary"></span>
              </span>
            </div>
            <div className="flex items-center gap-space-sm">
              <button
                className="inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 h-10 px-3 sm:px-space-md rounded-lg bg-surface-container-lowest text-on-surface font-body-medium text-body-medium shadow-sm hover:bg-surface-container-low transition-colors"
                type="button"
                onClick={p.download}
                disabled={!p.canDownload}
              >
                <span className="material-symbols-outlined text-[18px]">
                  {'download'}
                </span>
                <span>{'Download PDF'}</span>
              </button>
              {p.invoice.status === 'OPEN' && (
                <button
                  className="inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 h-10 px-3 sm:px-space-md rounded-lg bg-primary text-on-primary font-body-medium text-body-medium shadow-sm hover:bg-primary/95 transition-all"
                  type="button"
                  onClick={p.openHosted}
                  disabled={!p.invoice.hostedInvoiceUrl}
                >
                  <span className="material-symbols-outlined text-[18px]">
                    {'credit_card'}
                  </span>
                  <span>{'Pay invoice'}</span>
                  <span className="material-symbols-outlined text-[16px] opacity-75">
                    {'open_in_new'}
                  </span>
                </button>
              )}
            </div>
          </div>
          {!!p.invoice.nextPaymentAttempt && (
            <div className="rounded-xl p-space-md bg-amber-50 text-amber-900 shadow-sm flex items-start sm:items-center justify-between gap-space-md">
              <div className="flex items-start sm:items-center gap-space-sm">
                <span className="material-symbols-outlined text-amber-600 text-[22px] mt-0.5 sm:mt-0">
                  {'warning'}
                </span>
                <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-space-sm">
                  <span className="font-body-medium text-body-medium text-amber-900">
                    {p.invoice.attemptCount
                      ? `Payment attempt ${p.invoice.attemptCount} did not settle.`
                      : 'Payment retry scheduled.'}
                  </span>
                  <span className="font-body-dense text-body-dense text-amber-800">
                    {'Next automatic retry scheduled for '}
                    <strong className="font-medium text-amber-950">
                      {date(p.invoice.nextPaymentAttempt)}
                    </strong>
                    {'.'}
                  </span>
                </div>
              </div>
              <button
                className="text-amber-800 hover:text-amber-950 text-caption font-caption-medium uppercase tracking-wider shrink-0 underline underline-offset-4"
                type="button"
                onClick={p.portal}
              >
                {' Update Method '}
              </button>
            </div>
          )}
          <div className="bg-surface-container-lowest rounded-xl p-space-lg shadow-sm grid grid-cols-1 md:grid-cols-2 gap-space-xl">
            <div className="flex flex-col gap-space-md">
              <div className="flex items-center gap-space-xs text-on-surface">
                <span className="material-symbols-outlined text-secondary text-[20px]">
                  {'corporate_fare'}
                </span>
                <h2 className="font-section-title text-section-title">
                  {'Billed to'}
                </h2>
              </div>
              <div className="flex flex-col gap-space-xs text-on-surface-variant font-body-dense text-body-dense">
                <span className="font-body-medium text-body-medium text-on-surface">
                  {p.me.company.name}
                </span>
                <span>{p.me.company.email}</span>
              </div>
            </div>
            <div className="flex flex-col gap-space-md bg-surface-container-low/50 p-space-md rounded-lg">
              <div className="flex items-center gap-space-xs text-on-surface">
                <span className="material-symbols-outlined text-secondary text-[20px]">
                  {'receipt'}
                </span>
                <h2 className="font-section-title text-section-title">
                  {'Invoice details'}
                </h2>
              </div>
              <div className="grid grid-cols-2 gap-y-space-sm gap-x-space-md font-body-dense text-body-dense">
                <div className="flex flex-col">
                  <span className="font-caption text-caption text-on-surface-variant">
                    {'Invoice date'}
                  </span>
                  <span className="font-body-medium text-body-medium text-on-surface">
                    {date(p.invoice.createdAt)}
                  </span>
                </div>
                <div className="flex flex-col">
                  <span className="font-caption text-caption text-on-surface-variant">
                    {'Due date'}
                  </span>
                  <span className="font-body-medium text-body-medium text-on-surface">
                    {date(p.invoice.dueDate)}
                  </span>
                </div>
                <div className="flex flex-col">
                  <span className="font-caption text-caption text-on-surface-variant">
                    {'Billing period'}
                  </span>
                  <span className="font-body-medium text-body-medium text-on-surface">
                    {period(p.invoice.periodStart, p.invoice.periodEnd)}
                  </span>
                </div>
              </div>
            </div>
          </div>
          <div className="bg-surface-container-lowest rounded-xl shadow-sm overflow-hidden flex flex-col">
            <div className="p-space-lg flex items-center justify-between">
              <h2 className="font-section-title text-section-title text-on-surface">
                {'Invoice breakdown'}
              </h2>
              <span className="font-caption text-caption text-on-surface-variant">{`Currency: ${p.invoice.currency.toUpperCase()}`}</span>
            </div>
            <BreakdownCards lines={p.invoice.lines} />
            <div className="hidden md:block">
              <HorizontalScroll label="invoice breakdown columns">
                <table className="w-full table-fixed text-left font-body-dense text-body-dense invoice-breakdown">
                  <colgroup>
                    <col />
                    <col className="invoice-qty w-24" />
                    <col className="invoice-amount w-36" />
                  </colgroup>
                  <thead>
                    <tr className="bg-surface-container-low text-on-surface-variant font-table-header text-table-header uppercase">
                      <th className="py-space-sm px-space-lg">
                        {'Description'}
                      </th>
                      <th className="py-space-sm px-space-md text-center ">
                        {'Qty'}
                      </th>
                      <th
                        className="py-space-sm px-space-lg text-right whitespace-nowrap"
                        scope="col"
                      >
                        <span
                          className="inline-block"
                          data-amount-column-header
                        >
                          Amount
                        </span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {p.invoice.lines.length ? (
                      p.invoice.lines.map((line) => (
                        <tr
                          className="hover:bg-surface-container-low/40 transition-colors"
                          key={line.id}
                        >
                          <td className="py-space-md px-space-lg text-on-surface font-body-medium">
                            {line.description ?? 'Line item'}
                            <span className="font-caption text-caption text-secondary font-normal">
                              {line.periodStart
                                ? ` (${period(line.periodStart, line.periodEnd)})`
                                : ''}
                            </span>
                          </td>
                          <td className="py-space-md px-space-md text-center text-on-surface-variant font-mono-data">
                            {line.quantity ?? '—'}
                          </td>
                          <td className="py-space-md px-space-lg text-right font-mono-data text-on-surface tabular-nums whitespace-nowrap">
                            <span
                              className="inline-block"
                              data-amount-column-value
                            >
                              {money(line.amount, line.currency)}
                            </span>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={3} className="p-4">
                          No invoice lines recorded.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </HorizontalScroll>
            </div>
            <div className="p-space-lg bg-surface-container-low/30 flex justify-end">
              <div className="w-full sm:w-80 flex flex-col gap-space-xs font-body-dense text-body-dense">
                <div className="flex justify-between text-on-surface-variant py-1">
                  <span>{'Subtotal'}</span>
                  <span className="font-mono-data tabular-nums text-on-surface">
                    {money(p.invoice.subtotal, p.invoice.currency)}
                  </span>
                </div>
                <div className="flex justify-between text-on-surface-variant py-1">
                  <span>{'Total'}</span>
                  <span className="font-mono-data tabular-nums text-on-surface">
                    {money(p.invoice.total, p.invoice.currency)}
                  </span>
                </div>
                <div className="flex justify-between text-on-surface-variant py-1">
                  <span>{'Amount paid'}</span>
                  <span className="font-mono-data tabular-nums text-on-surface">
                    {money(p.invoice.amountPaid, p.invoice.currency)}
                  </span>
                </div>
                <div className="flex justify-between items-center pt-space-sm mt-space-xs text-on-surface">
                  <span className="font-section-title text-section-title">
                    {'Amount remaining'}
                  </span>
                  <span className="font-page-title text-page-title text-on-surface font-mono-data tabular-nums">
                    {money(p.invoice.amountRemaining, p.invoice.currency)}
                  </span>
                </div>
              </div>
            </div>
          </div>
          <div className="bg-surface-container-lowest rounded-xl shadow-sm overflow-hidden flex flex-col">
            <div className="p-space-lg flex items-center justify-between">
              <div className="flex items-center gap-space-xs">
                <span className="material-symbols-outlined text-secondary text-[22px]">
                  {'history_toggle_off'}
                </span>
                <h2 className="font-section-title text-section-title text-on-surface">
                  {'Linked payments'}
                </h2>
              </div>
              <span className="inline-flex items-center gap-1 font-caption text-caption text-secondary">
                {p.invoice.payments.length
                  ? `${p.invoice.payments.length} recorded`
                  : 'No linked payments'}
              </span>
            </div>
            <LinkedPaymentCards
              payments={p.invoice.payments}
              provider={gateway}
            />
            <div className="hidden md:block">
              <HorizontalScroll label="linked payment columns">
                <table className="w-full text-left font-body-dense text-body-dense">
                  <thead>
                    <tr className="bg-surface-container-low text-on-surface-variant font-table-header text-table-header uppercase">
                      <th className="py-space-sm px-space-lg">{'Date'}</th>
                      <th className="py-space-sm px-space-md">{'Provider'}</th>
                      <th className="py-space-sm px-space-md">{'Amount'}</th>
                      <th className="py-space-sm px-space-md">{'Status'}</th>
                      <th className="py-space-sm px-space-md">{'Notes'}</th>
                      <th className="py-space-sm px-space-lg text-right">
                        {'Refunded'}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-none">
                    {p.invoice.payments.length ? (
                      p.invoice.payments.map((payment) => (
                        <tr
                          className="hover:bg-surface-container-low/40 transition-colors"
                          key={payment.id}
                        >
                          <td className="py-space-md px-space-lg font-mono-data text-on-surface whitespace-nowrap">
                            {date(payment.paidAt)}
                          </td>
                          <td className="py-space-md px-space-md text-on-surface whitespace-nowrap">
                            <span className="inline-flex items-center gap-1.5 font-body-medium">
                              {gateway}
                            </span>
                          </td>
                          <td className="py-space-md px-space-md font-mono-data text-on-surface tabular-nums">
                            {money(payment.amount, payment.currency)}
                          </td>
                          <td className="py-space-md px-space-md whitespace-nowrap">
                            <span
                              className={
                                'inline-flex items-center gap-1 px-space-sm py-0.5 rounded-full font-caption-medium text-caption-medium ' +
                                statusClasses(payment.status)
                              }
                            >
                              {payment.status}
                            </span>
                          </td>
                          <td className="py-space-md px-space-md text-secondary font-body-dense">
                            {'Linked to invoice'}
                          </td>
                          <td className="py-space-md px-space-lg text-right font-mono-data text-secondary tabular-nums">
                            {money(payment.amountRefunded, payment.currency)}
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={6} className="p-4">
                          No linked payments have been recorded.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </HorizontalScroll>
            </div>
          </div>
        </div>
      </div>
    </WorkspaceShell>
  );
}

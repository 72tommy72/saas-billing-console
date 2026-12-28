import type { ReactNode } from 'react';
import type { InvoiceDetail } from '../../api/contracts';
import { date, money, period, statusClasses } from './format';

interface Field {
  label: string;
  value: ReactNode;
  multiline?: boolean;
}
interface Row {
  id: string;
  fields: Field[];
}

/** Phone-only alternative to the invoice detail tables. Each field has its own full-width row. */
function InvoiceCards({
  label,
  rows,
  empty,
}: {
  label: string;
  rows: Row[];
  empty: string;
}) {
  return (
    <div
      className="px-space-md pb-space-md md:hidden"
      data-invoice-cards={label}
    >
      {rows.length ? (
        <ul aria-label={label} className="space-y-space-sm">
          {rows.map((row) => (
            <li
              key={row.id}
              className="rounded-xl bg-surface-container-low/50 p-space-md shadow-sm"
            >
              <dl className="space-y-space-sm">
                {row.fields.map(({ label, value, multiline }) => (
                  <div key={label}>
                    <dt className="font-caption text-caption text-on-surface-variant">
                      {label}
                    </dt>
                    <dd
                      className={`mt-0.5 font-body-medium text-body-medium text-on-surface ${multiline ? 'text-pretty [overflow-wrap:anywhere]' : 'whitespace-nowrap'}`}
                    >
                      {value}
                    </dd>
                  </div>
                ))}
              </dl>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-xl bg-surface-container-low/50 p-space-md font-body-dense text-body-dense text-secondary">
          {empty}
        </p>
      )}
    </div>
  );
}

export function BreakdownCards({ lines }: Pick<InvoiceDetail, 'lines'>) {
  return (
    <InvoiceCards
      label="Invoice line items"
      empty="No invoice lines recorded."
      rows={lines.map((line) => ({
        id: line.id,
        fields: [
          {
            label: 'Description',
            value: line.description ?? 'Line item',
            multiline: true,
          },
          ...(line.periodStart && line.periodEnd
            ? [
                {
                  label: 'Billing period',
                  value: period(line.periodStart, line.periodEnd),
                },
              ]
            : []),
          { label: 'Quantity', value: line.quantity ?? '—' },
          {
            label: 'Amount',
            value: (
              <span className="font-mono-data tabular-nums">
                {money(line.amount, line.currency)}
              </span>
            ),
          },
        ],
      }))}
    />
  );
}

export function LinkedPaymentCards({
  payments,
  provider,
}: Pick<InvoiceDetail, 'payments'> & { provider: string }) {
  return (
    <InvoiceCards
      label="Linked payment records"
      empty="No linked payments have been recorded."
      rows={payments.map((payment) => ({
        id: payment.id,
        fields: [
          { label: 'Date', value: date(payment.paidAt) },
          { label: 'Provider', value: provider },
          {
            label: 'Amount',
            value: (
              <span className="font-mono-data tabular-nums">
                {money(payment.amount, payment.currency)}
              </span>
            ),
          },
          {
            label: 'Status',
            value: (
              <span
                className={`inline-flex items-center gap-1 px-space-sm py-0.5 rounded-full font-caption-medium text-caption-medium ${statusClasses(payment.status)}`}
              >
                {payment.status}
              </span>
            ),
          },
          { label: 'Notes', value: 'Linked to invoice' },
          {
            label: 'Refunded',
            value: (
              <span className="font-mono-data tabular-nums">
                {money(payment.amountRefunded, payment.currency)}
              </span>
            ),
          },
        ],
      }))}
    />
  );
}

import { useEffect, useMemo, useState } from 'react';
import { api } from '../../api/client';
import type { Page, PaymentRow, PaymentStatus } from '../../api/contracts';
import { ScreenState } from '../../components/screen-state';
import { errorText } from '../../components/use-resource';
import type { WorkspaceViewProps } from '../../components/workspace';
import { csvCell } from '../billing/format';
import { PaymentsView } from './payments.view';

export function PaymentsPage(p: WorkspaceViewProps) {
  const [status, setStatus] = useState<PaymentStatus | undefined>();
  const [page, setPage] = useState<Page<PaymentRow>>({
    data: [],
    nextCursor: null,
  });
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    setBusy(true);
    setError('');
    setPage({ data: [], nextCursor: null });
    api
      .payments(status)
      .then(
        (result) => {
          if (live) setPage(result);
        },
        (err) => {
          if (live) setError(errorText(err));
        },
      )
      .finally(() => {
        if (live) setBusy(false);
      });
    return () => {
      live = false;
    };
  }, [status]);
  const payments = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return page.data;
    return page.data.filter((row) =>
      [row.id, row.invoice?.number ?? '', row.status]
        .join(' ')
        .toLowerCase()
        .includes(term),
    );
  }, [page.data, search]);
  async function loadMore() {
    if (busy || !page.nextCursor) return;
    setBusy(true);
    setError('');
    try {
      const result = await api.payments(status, page.nextCursor);
      setPage((prev) => ({
        data: [...prev.data, ...result.data],
        nextCursor: result.nextCursor,
      }));
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }
  function exportCsv() {
    const rows = [
      [
        'Date',
        'Amount',
        'Refunded',
        'Currency',
        'Status',
        'Invoice',
        'Payment id',
      ],
      ...payments.map((row) => [
        row.paidAt ?? row.createdAt,
        row.amount,
        row.amountRefunded,
        row.currency.toUpperCase(),
        row.status,
        row.invoice?.number ?? '',
        row.id,
      ]),
    ];
    const url = URL.createObjectURL(
      new Blob([rows.map((row) => row.map(csvCell).join(',')).join('\r\n')], {
        type: 'text/csv;charset=utf-8',
      }),
    );
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'workspace-payments.csv';
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  if (busy && !page.data.length && !error)
    return <ScreenState title="Loading payments…" />;
  if (error && !page.data.length)
    return (
      <ScreenState title="Could not load payments">
        <p>{error}</p>
      </ScreenState>
    );
  return (
    <PaymentsView
      {...p}
      payments={payments}
      status={status}
      setStatus={(value) => {
        if (!busy) setStatus(value);
      }}
      search={search}
      setSearch={setSearch}
      busy={busy}
      more={!!page.nextCursor}
      loadMore={loadMore}
      exportCsv={exportCsv}
      error={error}
    />
  );
}

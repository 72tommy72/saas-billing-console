import { useCallback, useEffect, useState } from 'react';
import { api } from '../../api/client';
import type { Invoice, InvoiceStatus, Page } from '../../api/contracts';
import { ScreenState } from '../../components/screen-state';
import { errorText, useResource } from '../../components/use-resource';
import type { WorkspaceViewProps } from '../../components/workspace';
import { csvCell, navigateExternal } from './format';
import { InvoiceDetailView } from './invoice-detail.view';
import { InvoiceListView } from './invoice-list.view';

function download(invoice: Invoice, demo: boolean) {
  if (demo) navigateExternal(api.demoDocument(invoice.id));
  else if (invoice.invoicePdfUrl) navigateExternal(invoice.invoicePdfUrl);
}
export function InvoiceListPage(p: WorkspaceViewProps) {
  const [status, setStatus] = useState<InvoiceStatus>();
  const [search, setSearch] = useState('');
  const [year, setYear] = useState<number | null>(null);
  const [page, setPage] = useState<Page<Invoice>>({
    data: [],
    nextCursor: null,
  });
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    setBusy(true);
    setError('');
    setPage({ data: [], nextCursor: null });
    api
      .invoices(status)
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
  const invoices = page.data.filter(
    (row) =>
      (!year || row.createdAt.startsWith(String(year))) &&
      (!search.trim() ||
        (row.number ?? '').toLowerCase().includes(search.trim().toLowerCase())),
  );
  async function loadMore() {
    if (busy || !page.nextCursor) return;
    setBusy(true);
    setError('');
    const queryStatus = status;
    try {
      const result = await api.invoices(queryStatus, page.nextCursor);
      setPage((prev) =>
        prev.nextCursor === page.nextCursor
          ? {
              data: [...prev.data, ...result.data],
              nextCursor: result.nextCursor,
            }
          : prev,
      );
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }
  function exportCsv() {
    const rows = [
      [
        'Invoice number',
        'Created at (UTC)',
        'Status',
        'Currency',
        'Total (minor units)',
        'Amount due (minor units)',
      ],
      ...invoices.map((i) => [
        i.number ?? '',
        i.createdAt,
        i.status,
        i.currency.toUpperCase(),
        i.total,
        i.amountDue,
      ]),
    ];
    const url = URL.createObjectURL(
      new Blob([rows.map((r) => r.map(csvCell).join(',')).join('\r\n')], {
        type: 'text/csv;charset=utf-8',
      }),
    );
    const a = document.createElement('a');
    a.href = url;
    a.download = 'workspace-invoices.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  if (busy && !page.data.length && !error)
    return <ScreenState title="Loading invoices…" />;
  return (
    <InvoiceListView
      {...p}
      invoices={invoices}
      status={status}
      setStatus={(v) => {
        if (!busy) setStatus(v);
      }}
      year={year}
      toggleYear={() =>
        setYear((y) => (y ? null : new Date().getUTCFullYear()))
      }
      search={search}
      setSearch={setSearch}
      filtered={Boolean(status || search || year)}
      more={!!page.nextCursor}
      busy={busy}
      loadMore={loadMore}
      exportCsv={exportCsv}
      error={error}
      open={(id) =>
        window.location.assign(`/invoices/${encodeURIComponent(id)}`)
      }
      canDownload={(i) => p.demo || !!i.invoicePdfUrl}
      download={(i) => download(i, p.demo)}
      external={(i) => {
        if (i.hostedInvoiceUrl) navigateExternal(i.hostedInvoiceUrl);
      }}
    />
  );
}
export function InvoiceDetailPage(p: WorkspaceViewProps & { id: string }) {
  const load = useCallback(() => api.invoice(p.id), [p.id]);
  const { data, error, reload } = useResource(load);
  const [notice, setNotice] = useState('');
  if (error || !data)
    return (
      <ScreenState
        title={error ? 'Could not load invoice' : 'Loading invoice…'}
      >
        {error && (
          <>
            <p>{error}</p>
            <button className="text-primary underline mr-4" onClick={reload}>
              Try again
            </button>
            <a href="/invoices" className="text-primary underline">
              Back to invoices
            </a>
          </>
        )}
      </ScreenState>
    );
  return (
    <InvoiceDetailView
      {...p}
      invoice={data}
      notice={notice}
      canDownload={p.demo || !!data.invoicePdfUrl}
      download={() => download(data, p.demo)}
      openHosted={() => {
        if (data.hostedInvoiceUrl) navigateExternal(data.hostedInvoiceUrl);
      }}
      portal={async () => {
        try {
          navigateExternal((await api.portal()).url);
        } catch (err) {
          setNotice(errorText(err));
        }
      }}
    />
  );
}

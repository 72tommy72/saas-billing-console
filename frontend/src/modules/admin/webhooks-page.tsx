import { useEffect, useState } from 'react';
import { api } from '../../api/client';
import type {
  Page,
  WebhookEvent,
  WebhookEventStatus,
} from '../../api/contracts';
import { ScreenState } from '../../components/screen-state';
import { errorText } from '../../components/use-resource';
import type { WorkspaceViewProps } from '../../components/workspace';
import { WebhooksView } from './webhooks.view';

const initialStatus = (): WebhookEventStatus | undefined => {
  const value = new URLSearchParams(window.location.search).get('status');
  return value === 'FAILED' ||
    value === 'PENDING' ||
    value === 'PROCESSED' ||
    value === 'IGNORED'
    ? value
    : undefined;
};
export function WebhooksPage(p: WorkspaceViewProps) {
  const [status, setStatus] = useState<WebhookEventStatus | undefined>(
    initialStatus,
  );
  const [type, setType] = useState('');
  const [page, setPage] = useState<Page<WebhookEvent>>({
    data: [],
    nextCursor: null,
  });
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  useEffect(() => {
    let live = true;
    setBusy(true);
    setError('');
    api
      .webhookEvents({ status, type })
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
  }, [status, type]);
  async function loadMore() {
    if (!page.nextCursor || busy) return;
    setBusy(true);
    try {
      const result = await api.webhookEvents({ status, type }, page.nextCursor);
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
  async function retry(event: WebhookEvent) {
    setError('');
    setNotice('');
    try {
      const result = await api.retryWebhookEvent(event.id);
      setNotice(
        result.status === 'PROCESSED'
          ? `${event.stripeEventId} reprocessed successfully.`
          : `${event.stripeEventId} is still ${result.status.toLowerCase()}: ${result.lastError ?? 'no error recorded'}`,
      );
      setPage((prev) => ({
        ...prev,
        data: prev.data.map((row) => (row.id === result.id ? result : row)),
      }));
    } catch (err) {
      setError(errorText(err));
    }
  }
  if (busy && !page.data.length)
    return <ScreenState title="Loading webhook events…" />;
  if (error && !page.data.length)
    return (
      <ScreenState title="Could not load webhook events">
        <p>{error}</p>
      </ScreenState>
    );
  return (
    <WebhooksView
      {...p}
      events={page.data}
      status={status}
      setStatus={setStatus}
      type={type}
      setType={setType}
      busy={busy}
      more={!!page.nextCursor}
      loadMore={loadMore}
      retry={retry}
      notice={notice}
      error={error}
    />
  );
}

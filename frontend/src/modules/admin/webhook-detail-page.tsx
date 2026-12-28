import { useCallback, useState } from 'react';
import { api } from '../../api/client';
import type { WebhookEventDetail } from '../../api/contracts';
import { ScreenState } from '../../components/screen-state';
import { errorText, useResource } from '../../components/use-resource';
import type { WorkspaceViewProps } from '../../components/workspace';
import { WebhookDetailView } from './webhook-detail.view';

export function WebhookDetailPage(p: WorkspaceViewProps & { id: string }) {
  const load = useCallback(() => api.webhookEvent(p.id), [p.id]);
  const { data, error, reload } = useResource<WebhookEventDetail>(load);
  const [notice, setNotice] = useState('');
  const [actionError, setActionError] = useState('');
  const [busy, setBusy] = useState(false);
  if (error)
    return (
      <ScreenState title="Could not load the webhook event">
        <p>{error}</p>
        <a href="/admin/webhooks" className="text-primary underline">
          Back to webhooks
        </a>
      </ScreenState>
    );
  if (!data) return <ScreenState title="Loading the webhook event…" />;
  return (
    <WebhookDetailView
      {...p}
      event={data}
      notice={notice}
      error={actionError}
      busy={busy}
      retry={async () => {
        setBusy(true);
        setActionError('');
        setNotice('');
        try {
          const result = await api.retryWebhookEvent(data.id);
          setNotice(
            result.status === 'PROCESSED'
              ? 'Event reprocessed successfully.'
              : `Event is still ${result.status.toLowerCase()}: ${result.lastError ?? 'no error recorded'}`,
          );
          reload();
        } catch (err) {
          setActionError(errorText(err));
        } finally {
          setBusy(false);
        }
      }}
    />
  );
}

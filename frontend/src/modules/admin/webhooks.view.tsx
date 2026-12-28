// Layout and utility classes follow the supplied Stitch webhook events screen.
import type { WebhookEvent, WebhookEventStatus } from '../../api/contracts';
import { PlatformShell } from '../../components/platform-shell';
import { RecordCards } from '../../components/record-cards';
import type { WorkspaceViewProps } from '../../components/workspace';
import { statusClasses } from '../billing/format';

interface Props extends WorkspaceViewProps {
  events: WebhookEvent[];
  status?: WebhookEventStatus;
  setStatus: (value?: WebhookEventStatus) => void;
  type: string;
  setType: (value: string) => void;
  busy: boolean;
  more: boolean;
  loadMore: () => void;
  retry: (event: WebhookEvent) => void;
  notice: string;
  error: string;
}
const tabs: { value?: WebhookEventStatus; label: string }[] = [
  { value: undefined, label: 'All' },
  { value: 'FAILED', label: 'Failed' },
  { value: 'PENDING', label: 'Pending' },
  { value: 'PROCESSED', label: 'Processed' },
  { value: 'IGNORED', label: 'Ignored' },
];
function when(value: string) {
  return new Date(value).toLocaleString('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'UTC',
  });
}
export function WebhooksView(p: Props) {
  const failed = p.events.filter((event) => event.status === 'FAILED').length;
  return (
    <PlatformShell {...p} active="webhooks">
      <div className="max-w-7xl mx-auto px-space-lg py-space-lg flex flex-col gap-space-lg">
        {failed > 0 && (
          <div className="rounded-xl bg-error-container px-space-lg py-space-md flex flex-col gap-space-sm lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-start gap-space-sm">
              <span className="w-9 h-9 rounded-full bg-error text-on-error flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[20px]">
                  {'priority_high'}
                </span>
              </span>
              <div>
                <p className="font-body-medium text-body-medium text-on-error-container">
                  {`Delivery interruption: ${failed} failed ${failed === 1 ? 'event' : 'events'} on this page`}
                </p>
                <p className="font-caption text-caption text-on-error-container/80">
                  {'Fix the cause, then retry so the ledger stays reconciled.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              className="h-10 px-space-md rounded-lg bg-error text-on-error font-body-medium text-body-medium"
              onClick={() => {
                for (const event of p.events)
                  if (event.status === 'FAILED') p.retry(event);
              }}
            >
              {'Retry failed on this page'}
            </button>
          </div>
        )}
        <div>
          <nav className="flex items-center gap-space-xs font-caption text-caption text-on-surface-variant uppercase tracking-wider">
            <span>{'Stream telemetry'}</span>
            <span className="material-symbols-outlined text-[14px]">
              {'chevron_right'}
            </span>
            <span className="text-primary normal-case tracking-normal">
              {'Ingress router'}
            </span>
          </nav>
          <h1 className="font-page-title text-page-title text-on-surface mt-space-xs">
            {'Webhook events'}
          </h1>
          <p className="font-body-dense text-body-dense text-on-surface-variant">
            {
              'Stored Stripe webhook events, delivery attempts and retry state across every tenant ledger account.'
            }
          </p>
        </div>
        {p.notice && (
          <p
            role="status"
            className="rounded-lg bg-emerald-50 text-emerald-800 px-space-md py-space-sm font-body-dense text-body-dense"
          >
            {p.notice}
          </p>
        )}
        {p.error && (
          <p
            role="alert"
            className="rounded-lg bg-error-container text-on-error-container px-space-md py-space-sm font-body-dense text-body-dense"
          >
            {p.error}
          </p>
        )}
        <div className="bg-surface-container-lowest rounded-xl shadow-sm p-space-md flex flex-col gap-space-sm lg:flex-row lg:items-center lg:justify-between">
          <div
            className="flex items-center gap-space-xs overflow-x-auto"
            role="group"
            aria-label="Webhook status"
          >
            {tabs.map((tab) => (
              <button
                key={tab.label}
                type="button"
                aria-pressed={p.status === tab.value}
                className={
                  'px-space-sm py-1.5 rounded-lg font-caption-medium text-caption-medium whitespace-nowrap ' +
                  (p.status === tab.value
                    ? 'bg-primary text-on-primary'
                    : 'bg-surface-container text-on-surface-variant hover:bg-surface-container-high')
                }
                onClick={() => p.setStatus(tab.value)}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <label className="flex items-center gap-space-xs px-space-sm py-space-sm rounded-lg bg-surface-container-low">
            <span className="material-symbols-outlined text-secondary text-[18px]">
              {'search'}
            </span>
            <input
              className="bg-transparent outline-none font-body-dense text-body-dense w-full lg:w-64"
              placeholder="Filter by event type, e.g. invoice.paid"
              aria-label="Event type"
              value={p.type}
              onChange={(event) => p.setType(event.target.value)}
            />
          </label>
        </div>
        <section className="bg-surface-container-lowest rounded-xl shadow-sm overflow-hidden">
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left font-body-dense text-body-dense">
              <thead>
                <tr className="bg-surface-container-low text-on-surface-variant font-table-header text-table-header uppercase">
                  <th className="py-space-sm px-space-lg">{'Received at'}</th>
                  <th className="py-space-sm px-space-md">{'Event type'}</th>
                  <th className="py-space-sm px-space-md">
                    {'Stripe event id'}
                  </th>
                  <th className="py-space-sm px-space-md">{'Status'}</th>
                  <th className="py-space-sm px-space-md text-right">
                    {'Attempts'}
                  </th>
                  <th className="py-space-sm px-space-lg">{'Last error'}</th>
                </tr>
              </thead>
              <tbody>
                {p.events.map((event) => (
                  <tr
                    key={event.id}
                    className="border-t border-surface-container-highest/60 align-top"
                  >
                    <td className="py-space-md px-space-lg whitespace-nowrap text-on-surface">
                      <a
                        className="hover:text-primary"
                        href={`/admin/webhooks/${event.id}`}
                      >
                        {when(event.createdAt)}
                      </a>
                    </td>
                    <td className="py-space-md px-space-md">
                      <a
                        className="font-mono-data text-[12px] text-primary hover:underline"
                        href={`/admin/webhooks/${event.id}`}
                      >
                        {event.type}
                      </a>
                    </td>
                    <td className="py-space-md px-space-md font-mono-data text-[12px] text-on-surface-variant">
                      {event.stripeEventId}
                    </td>
                    <td className="py-space-md px-space-md">
                      <span
                        className={`inline-flex items-center gap-1 px-space-sm py-0.5 rounded-full font-caption-medium text-caption-medium ${statusClasses(event.status)}`}
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-current" />
                        {event.status}
                      </span>
                    </td>
                    <td className="py-space-md px-space-md text-right font-mono-data">
                      {event.attempts}
                    </td>
                    <td className="py-space-md px-space-lg text-on-surface-variant">
                      <span
                        className={event.lastError ? 'text-error' : undefined}
                      >
                        {event.lastError ?? '—'}
                      </span>
                      {event.status === 'FAILED' && (
                        <button
                          type="button"
                          className="ml-space-sm font-caption-medium text-caption-medium text-primary hover:underline"
                          onClick={() => p.retry(event)}
                        >
                          {'Retry'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
                {!p.events.length && (
                  <tr>
                    <td
                      colSpan={6}
                      className="p-6 text-center text-on-surface-variant"
                    >
                      {'No webhook events match these filters.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <RecordCards
            label="Webhook events"
            empty="No webhook events match these filters."
            rows={p.events.map((event) => ({
              id: event.id,
              fields: [
                { label: 'Received', value: when(event.createdAt) },
                { label: 'Event type', value: event.type, multiline: true },
                {
                  label: 'Stripe event id',
                  value: event.stripeEventId,
                  multiline: true,
                },
                { label: 'Status', value: event.status },
                { label: 'Attempts', value: event.attempts },
                {
                  label: 'Last error',
                  value: event.lastError ?? '—',
                  multiline: true,
                },
              ],
              actions: (
                <a
                  className="h-8 px-space-sm rounded-lg bg-surface-container-low font-caption-medium text-caption-medium text-on-surface inline-flex items-center"
                  href={`/admin/webhooks/${event.id}`}
                >
                  {'Open event'}
                </a>
              ),
            }))}
          />
          <div className="px-space-lg py-space-md border-t border-surface-container-highest/60 flex items-center justify-between gap-space-sm">
            <p className="font-caption text-caption text-on-surface-variant">
              {`Displaying ${p.events.length} webhook ${p.events.length === 1 ? 'event' : 'events'}`}
            </p>
            {p.more && (
              <button
                type="button"
                className="h-9 px-space-md rounded-lg bg-surface-container-low font-body-medium text-body-medium text-on-surface"
                onClick={p.loadMore}
                disabled={p.busy}
              >
                {p.busy ? 'Loading…' : 'Load more'}
              </button>
            )}
          </div>
        </section>
      </div>
    </PlatformShell>
  );
}

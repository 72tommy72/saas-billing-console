// Layout and utility classes follow the supplied Stitch audit log screens.
import { useState } from 'react';
import type { AuditEntry } from '../../api/contracts';
import { PlatformShell } from '../../components/platform-shell';
import { RecordCards } from '../../components/record-cards';
import { WorkspaceShell } from '../../components/workspace-shell';
import type { WorkspaceViewProps } from '../../components/workspace';
import type { AuditFilterState } from './audit-page';

interface Props extends WorkspaceViewProps {
  scope: 'company' | 'platform';
  filters: AuditFilterState;
  setFilters: (value: AuditFilterState) => void;
  entries: AuditEntry[];
  busy: boolean;
  more: boolean;
  loadMore: () => void;
  refresh: () => void;
  exportCsv: () => void;
  error: string;
  locked: boolean;
}
const entityTypes = [
  'Company',
  'User',
  'Invitation',
  'Subscription',
  'Invoice',
  'Payment',
  'Plan',
  'WebhookEvent',
  'System',
];
const actorTypes = [
  { value: '', label: 'All actors' },
  { value: 'USER', label: 'User' },
  { value: 'STRIPE', label: 'Stripe' },
  { value: 'SYSTEM', label: 'System' },
];
function actorName(entry: AuditEntry) {
  if (entry.actor?.name) return entry.actor.name;
  if (entry.actor?.email) return entry.actor.email;
  return entry.actorType === 'STRIPE'
    ? 'Stripe Gateway'
    : entry.actorType === 'SYSTEM'
      ? 'System worker'
      : 'Unknown actor';
}
function timestamp(value: string) {
  return new Date(value).toLocaleString('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'UTC',
  });
}
export function AuditView(p: Props) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const platform = p.scope === 'platform';
  const body = (
    <div className="max-w-7xl mx-auto px-space-lg py-space-lg flex flex-col gap-space-lg">
      <div className="flex flex-col gap-space-md lg:flex-row lg:items-end lg:justify-between">
        <div>
          <nav className="flex items-center gap-space-xs font-caption text-caption text-on-surface-variant uppercase tracking-wider">
            <span>
              {platform ? 'Compliance ledger' : 'Organization settings'}
            </span>
            <span className="material-symbols-outlined text-[14px]">
              {'chevron_right'}
            </span>
            <span className="text-primary normal-case tracking-normal">
              {platform ? 'System activity' : 'Audit log'}
            </span>
          </nav>
          <h1 className="font-page-title text-page-title text-on-surface mt-space-xs">
            {platform ? 'Platform audit log' : 'Audit log'}
          </h1>
          <p className="font-body-dense text-body-dense text-on-surface-variant">
            {platform
              ? 'Immutable cross-tenant ledger of operator actions, automated Stripe webhooks, and billing mutations.'
              : `Immutable compliance ledger of all authentication, billing, subscription, and user permission events for ${p.me.company.name.replace(/\.$/, '')}.`}
          </p>
        </div>
        <div className="flex items-center gap-space-sm">
          <span className="inline-flex items-center gap-space-xs px-space-sm py-1 rounded-full bg-surface-container-low font-caption-medium text-caption-medium text-on-surface-variant">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            {'Append-only ledger'}
          </span>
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

      {p.locked ? (
        <section className="bg-surface-container-lowest rounded-xl shadow-sm p-space-xl flex flex-col items-center text-center gap-space-md">
          <span className="w-12 h-12 rounded-full bg-secondary-container text-primary flex items-center justify-center">
            <span className="material-symbols-outlined text-[24px]">
              {'lock'}
            </span>
          </span>
          <h2 className="font-section-title text-section-title text-on-surface">
            {'Audit log is available on Pro and Business plans'}
          </h2>
          <p className="font-body-dense text-body-dense text-on-surface-variant max-w-xl">
            {`${p.me.company.name} is on a plan without compliance logging. Upgrade to keep an immutable record of billing and permission events.`}
          </p>
          <a
            className="inline-flex items-center justify-center h-10 px-space-lg rounded-lg bg-primary text-on-primary font-body-medium text-body-medium"
            href="/subscription"
          >
            {'Upgrade plan'}
          </a>
        </section>
      ) : (
        <>
          <section className="bg-surface-container-lowest rounded-xl shadow-sm p-space-md flex flex-col gap-space-sm">
            <div className="flex flex-col gap-space-sm lg:flex-row lg:items-center">
              <label className="flex items-center gap-space-xs px-space-sm py-space-sm rounded-lg bg-surface-container-low flex-1">
                <span className="material-symbols-outlined text-secondary text-[18px]">
                  {'search'}
                </span>
                <input
                  className="bg-transparent outline-none font-body-dense text-body-dense w-full"
                  placeholder="Action code, e.g. invitation.created"
                  aria-label="Action code"
                  value={p.filters.action}
                  onChange={(event) =>
                    p.setFilters({ ...p.filters, action: event.target.value })
                  }
                />
              </label>
              <div className="flex flex-wrap items-center gap-space-sm">
                <label className="flex items-center gap-space-xs px-space-sm py-space-sm rounded-lg bg-surface-container-low">
                  <span className="font-caption text-caption text-on-surface-variant uppercase tracking-wider">
                    {'Entity'}
                  </span>
                  <select
                    aria-label="Entity type"
                    className="bg-transparent outline-none font-body-dense text-body-dense"
                    value={p.filters.entityType}
                    onChange={(event) =>
                      p.setFilters({
                        ...p.filters,
                        entityType: event.target.value,
                      })
                    }
                  >
                    <option value="">{'All entities'}</option>
                    {entityTypes.map((type) => (
                      <option key={type} value={type}>
                        {type}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex items-center gap-space-xs px-space-sm py-space-sm rounded-lg bg-surface-container-low">
                  <select
                    aria-label="Actor type"
                    className="bg-transparent outline-none font-body-dense text-body-dense"
                    value={p.filters.actorType}
                    onChange={(event) =>
                      p.setFilters({
                        ...p.filters,
                        actorType: event.target
                          .value as AuditFilterState['actorType'],
                      })
                    }
                  >
                    {actorTypes.map((type) => (
                      <option key={type.label} value={type.value}>
                        {type.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex items-center gap-space-xs px-space-sm py-space-sm rounded-lg bg-surface-container-low">
                  <select
                    aria-label="Date range"
                    className="bg-transparent outline-none font-body-dense text-body-dense"
                    value={p.filters.days}
                    onChange={(event) =>
                      p.setFilters({ ...p.filters, days: event.target.value })
                    }
                  >
                    <option value="7">{'Last 7 days'}</option>
                    <option value="30">{'Last 30 days'}</option>
                    <option value="90">{'Last 90 days'}</option>
                    <option value="">{'All time'}</option>
                  </select>
                </label>
                {platform && (
                  <label className="flex items-center gap-space-xs px-space-sm py-space-sm rounded-lg bg-surface-container-low">
                    <input
                      className="bg-transparent outline-none font-body-dense text-body-dense w-56"
                      placeholder="Company id (optional)"
                      aria-label="Company id"
                      value={p.filters.companyId}
                      onChange={(event) =>
                        p.setFilters({
                          ...p.filters,
                          companyId: event.target.value,
                        })
                      }
                    />
                  </label>
                )}
                <button
                  type="button"
                  className="h-9 w-9 rounded-lg bg-surface-container-low text-secondary hover:bg-surface-container flex items-center justify-center"
                  onClick={p.refresh}
                  aria-label="Refresh audit log"
                >
                  <span className="material-symbols-outlined text-[18px]">
                    {'refresh'}
                  </span>
                </button>
              </div>
            </div>
          </section>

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
                    <th className="py-space-sm px-space-lg">{'Timestamp'}</th>
                    <th className="py-space-sm px-space-md">{'Actor'}</th>
                    <th className="py-space-sm px-space-md">
                      {'Event & action'}
                    </th>
                    <th className="py-space-sm px-space-md">{'Entity'}</th>
                    <th className="py-space-sm px-space-md">{'Request id'}</th>
                    <th className="py-space-sm px-space-lg text-right">
                      {'Details'}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {p.entries.map((entry) => (
                    <AuditRow
                      key={entry.id}
                      entry={entry}
                      expanded={expanded === entry.id}
                      onToggle={() =>
                        setExpanded(expanded === entry.id ? null : entry.id)
                      }
                    />
                  ))}
                  {!p.entries.length && (
                    <tr>
                      <td
                        colSpan={6}
                        className="p-6 text-center text-on-surface-variant"
                      >
                        {'No audit records match these filters.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <RecordCards
              label="Audit records"
              empty="No audit records match these filters."
              rows={p.entries.map((entry) => ({
                id: entry.id,
                fields: [
                  { label: 'Timestamp', value: timestamp(entry.createdAt) },
                  { label: 'Actor', value: actorName(entry) },
                  {
                    label: 'Action',
                    value: (
                      <span className="font-mono-data text-primary">
                        {entry.action}
                      </span>
                    ),
                  },
                  { label: 'Entity', value: `${entry.entityType}` },
                  {
                    label: 'Request id',
                    value: entry.requestId ?? '—',
                    multiline: true,
                  },
                ],
                actions: (
                  <button
                    type="button"
                    className="h-8 px-space-sm rounded-lg bg-surface-container-low font-caption-medium text-caption-medium text-on-surface"
                    onClick={() =>
                      setExpanded(expanded === entry.id ? null : entry.id)
                    }
                  >
                    {expanded === entry.id ? 'Hide payload' : 'Show payload'}
                  </button>
                ),
              }))}
            />
            {p.entries
              .filter((entry) => entry.id === expanded)
              .map((entry) => (
                <div
                  key={entry.id}
                  className="px-space-md pb-space-md md:hidden"
                >
                  <AuditPayload entry={entry} />
                </div>
              ))}
            <div className="px-space-lg py-space-md flex flex-col gap-space-sm sm:flex-row sm:items-center sm:justify-between border-t border-surface-container-highest/60">
              <p className="font-caption text-caption text-on-surface-variant">
                {`Displaying ${p.entries.length} audit ${p.entries.length === 1 ? 'record' : 'records'} · Cursor pagination`}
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
        </>
      )}
    </div>
  );
  return platform ? (
    <PlatformShell {...p} active="audit">
      {body}
    </PlatformShell>
  ) : (
    <WorkspaceShell {...p} active="audit">
      {body}
    </WorkspaceShell>
  );
}

function AuditPayload({ entry }: { entry: AuditEntry }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="rounded-lg bg-surface-container-low p-space-md flex flex-col gap-space-sm">
      <div className="flex items-center justify-between gap-space-sm">
        <span className="font-caption text-caption uppercase tracking-wider text-on-surface-variant">
          {'Payload'}
        </span>
        <button
          type="button"
          className="font-caption-medium text-caption-medium text-primary hover:underline"
          onClick={() => {
            void navigator.clipboard
              ?.writeText(JSON.stringify(entry, null, 2))
              .then(() => {
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              });
          }}
        >
          {copied ? 'Copied' : 'Copy JSON'}
        </button>
      </div>
      <pre className="overflow-x-auto rounded-lg bg-[#111827] text-[#e5e7eb] p-space-sm font-mono-data text-[12px] leading-5">
        {JSON.stringify(entry.metadata ?? {}, null, 2)}
      </pre>
    </div>
  );
}

function AuditRow({
  entry,
  expanded,
  onToggle,
}: {
  entry: AuditEntry;
  expanded: boolean;
  onToggle: () => void;
}) {
  return (
    <>
      <tr className="border-t border-surface-container-highest/60 align-top">
        <td className="py-space-md px-space-lg whitespace-nowrap text-on-surface">
          {timestamp(entry.createdAt)}
        </td>
        <td className="py-space-md px-space-md">
          <div className="flex items-center gap-space-sm">
            <span className="w-7 h-7 rounded-full bg-secondary-container text-primary flex items-center justify-center font-caption-medium text-caption-medium">
              {(entry.actor?.name ?? entry.actorType).slice(0, 2).toUpperCase()}
            </span>
            <div>
              <p className="font-body-medium text-body-medium text-on-surface">
                {actorName(entry)}
              </p>
              <p className="font-caption text-caption text-on-surface-variant">
                {entry.actorType === 'USER'
                  ? 'Admin'
                  : entry.actorType === 'STRIPE'
                    ? 'Automated webhook'
                    : 'Automated'}
              </p>
            </div>
          </div>
        </td>
        <td className="py-space-md px-space-md">
          <p className="font-body-medium text-body-medium text-on-surface">
            {entry.action.replace(/[._]/g, ' ')}
          </p>
          <p className="font-mono-data text-[12px] text-primary">
            {entry.action}
          </p>
        </td>
        <td className="py-space-md px-space-md text-on-surface-variant">
          <p>{entry.entityType}</p>
          {entry.entityId && (
            <p className="font-mono-data text-[12px] truncate max-w-[16rem]">
              {entry.entityId}
            </p>
          )}
        </td>
        <td className="py-space-md px-space-md font-mono-data text-[12px] text-on-surface-variant whitespace-nowrap">
          {entry.requestId ?? '—'}
        </td>
        <td className="py-space-md px-space-lg text-right">
          <button
            type="button"
            className="h-8 w-8 rounded-lg bg-surface-container-low text-secondary hover:bg-surface-container inline-flex items-center justify-center"
            aria-label={expanded ? 'Hide details' : 'Show details'}
            aria-expanded={expanded}
            onClick={onToggle}
          >
            <span className="material-symbols-outlined text-[18px]">
              {expanded ? 'expand_less' : 'expand_more'}
            </span>
          </button>
        </td>
      </tr>
      {expanded && (
        <tr className="bg-surface-container-low/40">
          <td colSpan={6} className="px-space-lg pb-space-md">
            <AuditPayload entry={entry} />
            <p className="mt-space-xs font-caption text-caption text-on-surface-variant">
              Stored immutably; rows are never edited.
            </p>
          </td>
        </tr>
      )}
    </>
  );
}

import { useCallback, useEffect, useState } from 'react';
import { api, ApiError } from '../../api/client';
import type { AuditActor, AuditEntry, Page } from '../../api/contracts';
import { ScreenState } from '../../components/screen-state';
import { errorText } from '../../components/use-resource';
import type { WorkspaceViewProps } from '../../components/workspace';
import { csvCell } from '../billing/format';
import { AuditView } from './audit.view';

export interface AuditFilterState {
  action: string;
  entityType: string;
  actorType: '' | AuditActor;
  days: string;
  companyId: string;
}
const initial: AuditFilterState = {
  action: '',
  entityType: '',
  actorType: '',
  days: '30',
  companyId: '',
};
export function AuditPage(
  p: WorkspaceViewProps & { scope: 'company' | 'platform' },
) {
  const [filters, setFilters] = useState<AuditFilterState>(initial);
  const [page, setPage] = useState<Page<AuditEntry>>({
    data: [],
    nextCursor: null,
  });
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [locked, setLocked] = useState(false);
  const [revision, setRevision] = useState(0);

  const load = useCallback(
    async (cursor?: string) => {
      setBusy(true);
      setError('');
      const from = filters.days
        ? new Date(Date.now() - Number(filters.days) * 86_400_000).toISOString()
        : undefined;
      const query = {
        ...(filters.action.trim() ? { action: filters.action.trim() } : {}),
        ...(filters.entityType ? { entityType: filters.entityType } : {}),
        ...(filters.actorType ? { actorType: filters.actorType } : {}),
        ...(from ? { from } : {}),
        ...(filters.companyId ? { companyId: filters.companyId } : {}),
      };
      try {
        const call =
          p.scope === 'platform' ? api.platformAuditLog : api.auditLog;
        const result = await call(query, cursor);
        setLocked(false);
        setPage((prev) =>
          cursor
            ? {
                data: [...prev.data, ...result.data],
                nextCursor: result.nextCursor,
              }
            : result,
        );
      } catch (err) {
        if (
          err instanceof ApiError &&
          err.body.code === 'FEATURE_NOT_AVAILABLE'
        )
          setLocked(true);
        else setError(errorText(err));
        if (!cursor) setPage({ data: [], nextCursor: null });
      } finally {
        setBusy(false);
      }
    },
    [filters, p.scope],
  );
  useEffect(() => {
    void load();
  }, [load, revision]);

  function exportCsv() {
    const rows = [
      [
        'Timestamp',
        'Actor',
        'Actor type',
        'Action',
        'Entity',
        'Entity id',
        'Request id',
      ],
      ...page.data.map((entry) => [
        entry.createdAt,
        entry.actor?.email ?? entry.actor?.name ?? entry.actorType,
        entry.actorType,
        entry.action,
        entry.entityType,
        entry.entityId ?? '',
        entry.requestId ?? '',
      ]),
    ];
    const url = URL.createObjectURL(
      new Blob([rows.map((row) => row.map(csvCell).join(',')).join('\r\n')], {
        type: 'text/csv;charset=utf-8',
      }),
    );
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${p.scope}-audit-log.csv`;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  if (locked)
    return (
      <AuditView
        {...p}
        filters={filters}
        setFilters={setFilters}
        entries={[]}
        busy={false}
        more={false}
        loadMore={() => undefined}
        refresh={() => setRevision((value) => value + 1)}
        exportCsv={exportCsv}
        error=""
        locked
      />
    );
  if (busy && !page.data.length)
    return <ScreenState title="Loading the audit log…" />;
  return (
    <AuditView
      {...p}
      filters={filters}
      setFilters={setFilters}
      entries={page.data}
      busy={busy}
      more={!!page.nextCursor}
      loadMore={() => void load(page.nextCursor ?? undefined)}
      refresh={() => setRevision((value) => value + 1)}
      exportCsv={exportCsv}
      error={error}
      locked={false}
    />
  );
}

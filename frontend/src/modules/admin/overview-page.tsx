import { useCallback } from 'react';
import { api } from '../../api/client';
import type { AdminMetrics } from '../../api/contracts';
import { ScreenState } from '../../components/screen-state';
import { useResource } from '../../components/use-resource';
import type { WorkspaceViewProps } from '../../components/workspace';
import { OverviewView } from './overview.view';

export function AdminOverviewPage(p: WorkspaceViewProps) {
  const load = useCallback(() => api.adminMetrics(), []);
  const { data, error, reload } = useResource<AdminMetrics>(load);
  if (error)
    return (
      <ScreenState title="Could not load platform metrics">
        <p>{error}</p>
        <button className="text-primary underline" onClick={reload}>
          Try again
        </button>
      </ScreenState>
    );
  if (!data) return <ScreenState title="Loading platform metrics…" />;
  return <OverviewView {...p} metrics={data} refresh={reload} />;
}

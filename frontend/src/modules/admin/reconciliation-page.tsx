import { useCallback, useState } from 'react';
import { api } from '../../api/client';
import type { ReconciliationReport } from '../../api/contracts';
import { errorText, useResource } from '../../components/use-resource';
import { ScreenState } from '../../components/screen-state';
import type { WorkspaceViewProps } from '../../components/workspace';
import { ReconciliationView } from './reconciliation.view';

export function ReconciliationPage(p: WorkspaceViewProps) {
  const metrics = useResource(useCallback(() => api.adminMetrics(), []));
  const [report, setReport] = useState<ReconciliationReport | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [max, setMax] = useState('10000');
  if (metrics.error)
    return (
      <ScreenState title="Could not load reconciliation state">
        <p>{metrics.error}</p>
      </ScreenState>
    );
  if (!metrics.data)
    return <ScreenState title="Loading reconciliation state…" />;
  return (
    <ReconciliationView
      {...p}
      lastRun={metrics.data.lastReconciliation}
      report={report}
      busy={busy}
      error={error}
      max={max}
      setMax={setMax}
      run={async () => {
        setBusy(true);
        setError('');
        try {
          setReport(await api.reconcile(Number(max) || 10000));
          metrics.reload();
        } catch (err) {
          setError(errorText(err));
        } finally {
          setBusy(false);
        }
      }}
    />
  );
}

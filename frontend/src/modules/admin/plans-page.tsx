import { useCallback, useState } from 'react';
import { api } from '../../api/client';
import type { AdminPlan } from '../../api/contracts';
import { ScreenState } from '../../components/screen-state';
import { errorText, useResource } from '../../components/use-resource';
import type { WorkspaceViewProps } from '../../components/workspace';
import { PlansView } from './plans.view';

export function PlansPage(p: WorkspaceViewProps) {
  const load = useCallback(() => api.adminPlans(), []);
  const { data, error, reload } = useResource<AdminPlan[]>(load);
  const [notice, setNotice] = useState('');
  const [actionError, setActionError] = useState('');
  if (error)
    return (
      <ScreenState title="Could not load the plans catalogue">
        <p>{error}</p>
        <button className="text-primary underline" onClick={reload}>
          Try again
        </button>
      </ScreenState>
    );
  if (!data) return <ScreenState title="Loading plans…" />;
  return (
    <PlansView
      {...p}
      plans={data}
      notice={notice}
      error={actionError}
      archive={async (plan) => {
        setActionError('');
        try {
          await api.archivePlan(plan.id);
          setNotice(`${plan.name} archived. Existing subscriptions keep it.`);
          reload();
        } catch (err) {
          setActionError(errorText(err));
        }
      }}
    />
  );
}

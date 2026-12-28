import { useCallback, useState } from 'react';
import { api } from '../../api/client';
import type { AdminPlan } from '../../api/contracts';
import { ScreenState } from '../../components/screen-state';
import { errorText, useResource } from '../../components/use-resource';
import type { WorkspaceViewProps } from '../../components/workspace';
import { PlanEditorView } from './plan-editor.view';

export function PlanEditorPage(p: WorkspaceViewProps & { id: string }) {
  const load = useCallback(() => api.adminPlans(), []);
  const { data, error, reload } = useResource<AdminPlan[]>(load);
  const [notice, setNotice] = useState('');
  const [actionError, setActionError] = useState('');
  if (error)
    return (
      <ScreenState title="Could not load the plan">
        <p>{error}</p>
        <button className="text-primary underline" onClick={reload}>
          Try again
        </button>
      </ScreenState>
    );
  if (!data) return <ScreenState title="Loading the plan…" />;
  const plan = data.find((entry) => entry.id === p.id) ?? null;
  if (!plan)
    return (
      <ScreenState title="Plan not found">
        <a href="/admin/plans" className="text-primary underline">
          Back to the catalogue
        </a>
      </ScreenState>
    );
  return (
    <PlanEditorView
      {...p}
      plan={plan}
      notice={notice}
      error={actionError}
      save={async (input) => {
        setActionError('');
        setNotice('');
        try {
          const updated = await api.updatePlan(plan.id, input);
          setNotice(
            updated.unitAmount !== plan.unitAmount
              ? 'Plan saved. A new Stripe price was created; existing subscribers keep their current price.'
              : 'Plan saved.',
          );
          reload();
        } catch (err) {
          setActionError(errorText(err));
        }
      }}
    />
  );
}
export function NewPlanPage(p: WorkspaceViewProps) {
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  return (
    <PlanEditorView
      {...p}
      plan={null}
      notice={notice}
      error={error}
      save={async (input) => {
        setError('');
        setNotice('');
        try {
          const created = await api.createPlan({
            name: input.name ?? 'New plan',
            description: input.description ?? null,
            unitAmount: input.unitAmount ?? 0,
            currency: input.currency ?? 'usd',
            interval: input.interval ?? 'MONTH',
            trialDays: input.trialDays ?? null,
            features: input.features ?? {},
          });
          window.location.assign(`/admin/plans/${created.id}`);
        } catch (err) {
          setError(errorText(err));
        }
      }}
    />
  );
}

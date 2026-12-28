import { useCallback, useState } from 'react';
import { api } from '../../api/client';
import type { Plan } from '../../api/contracts';
import { ScreenState } from '../../components/screen-state';
import { useResource } from '../../components/use-resource';
import { PricingView } from './pricing.view';

export function PricingPage() {
  const load = useCallback(() => api.plans(), []);
  const { data, error, reload } = useResource<Plan[]>(load);
  const [annual, setAnnual] = useState(false);
  if (error)
    return (
      <ScreenState title="Could not load pricing">
        <p>{error}</p>
        <button className="text-primary underline" onClick={reload}>
          Try again
        </button>
      </ScreenState>
    );
  if (!data) return <ScreenState title="Loading pricing…" />;
  return (
    <PricingView
      plans={data}
      annual={annual}
      toggleAnnual={() => setAnnual((value) => !value)}
    />
  );
}

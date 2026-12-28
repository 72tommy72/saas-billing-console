import { useEffect, useState } from 'react';
import { api } from '../../api/client';
import type { Plan } from '../../api/contracts';
import { ScreenState } from '../../components/screen-state';
import { errorText, useResource } from '../../components/use-resource';
import type { WorkspaceViewProps } from '../../components/workspace';
import { BillingDialog } from './billing-dialog';
import { money, navigateExternal } from './format';
import { SubscriptionView } from './subscription.view';

async function load() {
  const [subscription, plans, entitlements] = await Promise.all([
    api.subscription(),
    api.plans(),
    api.entitlements(),
  ]);
  return { subscription, plans, entitlements };
}
export function SubscriptionPage(p: WorkspaceViewProps) {
  const { data, error, reload, setData } = useResource(load);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [cancelOpen, setCancelOpen] = useState(false);
  const [atPeriodEnd, setAtPeriodEnd] = useState(true);
  const [target, setTarget] = useState<Plan | null>(null);
  useEffect(() => {
    const close = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) {
        setCancelOpen(false);
        setTarget(null);
      }
    };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [busy]);
  async function act(f: () => Promise<unknown>, message: string) {
    if (busy) return;
    setBusy(true);
    setNotice('');
    try {
      await f();
      setCancelOpen(false);
      setTarget(null);
      if (message) {
        try {
          setData(await load());
          setNotice(message);
        } catch {
          setNotice(
            `${message} Refresh this page to see the latest subscription.`,
          );
        }
      }
    } catch (err) {
      setNotice(errorText(err));
      setCancelOpen(false);
      setTarget(null);
    } finally {
      setBusy(false);
    }
  }
  if (error || !data)
    return (
      <ScreenState
        title={error ? 'Could not load subscription' : 'Loading subscription…'}
      >
        {error && (
          <>
            <p>{error}</p>
            <button className="text-primary underline" onClick={reload}>
              Try again
            </button>
          </>
        )}
      </ScreenState>
    );
  if (!data.subscription)
    return (
      <ScreenState title="No active subscription">
        <p>{notice || 'Choose a billing plan to activate your workspace.'}</p>
        <a className="mt-4 inline-block text-primary underline" href="/plans">
          Choose a plan
        </a>
        <a className="ml-4 text-primary underline" href="/overview">
          Overview
        </a>
      </ScreenState>
    );
  const current = data.subscription;
  const plans = data.plans.filter(
    (plan) =>
      plan.interval === (current.interval ?? current.plan.interval) &&
      plan.currency === (current.currency ?? current.plan.currency),
  );
  return (
    <>
      <SubscriptionView
        {...p}
        subscription={current}
        entitlements={data.entitlements}
        plans={plans}
        currentDescription={
          data.plans.find((x) => x.id === current.plan.id)?.description ?? null
        }
        notice={notice}
        busy={busy}
        resume={() => void act(api.resume, 'Cancellation removed.')}
        portal={() =>
          void act(async () => {
            navigateExternal((await api.portal()).url);
          }, '')
        }
        choosePlan={setTarget}
        cancelOpen={cancelOpen}
        openCancel={() => {
          setAtPeriodEnd(true);
          setCancelOpen(true);
        }}
        closeCancel={() => setCancelOpen(false)}
        atPeriodEnd={atPeriodEnd}
        setAtPeriodEnd={setAtPeriodEnd}
        confirmCancel={() =>
          void act(
            () => api.cancel(atPeriodEnd),
            atPeriodEnd ? 'Cancellation scheduled.' : 'Subscription canceled.',
          )
        }
      />
      {target && (
        <BillingDialog
          title={`Change to ${target.name}?`}
          subtitle={`${p.me.company.name} (${current.plan.name})`}
          onClose={() => setTarget(null)}
          actions={
            <>
              <button
                className="w-full sm:w-auto h-10 px-4 rounded-lg bg-surface-container-low text-on-surface"
                type="button"
                onClick={() => setTarget(null)}
              >
                Keep current plan
              </button>
              <button
                className="w-full sm:w-auto h-10 px-4 rounded-lg bg-primary text-on-primary font-body-medium"
                type="button"
                disabled={busy}
                onClick={() =>
                  void act(() => api.changePlan(target.id), 'Plan updated.')
                }
              >
                Confirm change
              </button>
            </>
          }
        >
          <p className="font-body-dense text-body-dense text-on-surface-variant">
            The new recurring price is{' '}
            {money(target.unitAmount, target.currency)}. Stripe may apply a
            prorated charge or credit. Continuing also removes any scheduled
            cancellation.
          </p>
        </BillingDialog>
      )}
    </>
  );
}

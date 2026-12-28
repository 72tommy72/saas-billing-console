import { useEffect, useState } from 'react';
import { api } from '../../api/client';
import type { Interval, Subscription } from '../../api/contracts';
import { ActionButton, ScreenState } from '../../components/screen-state';
import { errorText, useResource } from '../../components/use-resource';
import type { WorkspaceViewProps } from '../../components/workspace';
import { CheckoutSuccessView } from './checkout-success.view';
import { FirstPlanView } from './first-plan.view';
import { navigateExternal } from './format';

export function FirstPlanPage(props: WorkspaceViewProps) {
  const { data, error: loadingError } = useResource(api.plans);
  const [interval, setInterval] = useState<Interval>('MONTH');
  const [waiting, setWaiting] = useState('');
  const [error, setError] = useState('');
  async function checkout(id: string) {
    if (waiting) return;
    setWaiting(id);
    setError('');
    try {
      navigateExternal((await api.checkout(id)).url);
    } catch (err) {
      setError(errorText(err));
      setWaiting('');
    }
  }
  if (!data && !loadingError) return <ScreenState title="Loading plans…" />;
  return (
    <FirstPlanView
      {...props}
      plans={(data ?? []).filter(
        (plan) => plan.isActive && plan.interval === interval,
      )}
      interval={interval}
      setInterval={setInterval}
      error={error || loadingError}
      checkout={checkout}
      waiting={waiting}
    />
  );
}
export function CheckoutSuccessPage({ demo }: { demo: boolean }) {
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  // Paymob appends its own verdict to the redirect. It is display-only: the
  // subscription itself still comes from the HMAC-verified callback.
  const params = new URLSearchParams(window.location.search);
  const declined =
    params.get('success') === 'false' ||
    params.get('error_occured') === 'true' ||
    params.get('txn_response_code') === 'DECLINED';
  const reason = params.get('data.message') ?? '';
  const [status, setStatus] = useState(
    declined
      ? 'The provider reported that this payment did not go through.'
      : 'Waiting for subscription confirmation.',
  );
  const [check, setCheck] = useState(0);
  const id = params.get('session_id');
  useEffect(() => {
    if (!id || declined) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let attempts = 0;
    const poll = async () => {
      try {
        const reply = await api.checkoutStatus(id, controller.signal);
        if (reply.checkoutStatus === 'expired') {
          window.location.assign('/billing/cancel');
          return;
        }
        if (
          reply.checkoutStatus === 'complete' &&
          (reply.subscriptionStatus === 'ACTIVE' ||
            reply.subscriptionStatus === 'TRIALING')
        ) {
          const current = await api.subscription(controller.signal);
          if (
            current &&
            current.stripeSubscriptionId === reply.providerSubscriptionId &&
            (current.status === 'ACTIVE' || current.status === 'TRIALING')
          ) {
            setSubscription(current);
            setStatus(
              demo
                ? 'The local simulator applied the subscription webhook.'
                : 'The provider callback is verified and your workspace reports this subscription is active.',
            );
            return;
          }
        }
        if (++attempts < 7) timer = setTimeout(poll, 2000);
        else
          setStatus(
            'Still waiting for Stripe. Check again or return to your dashboard.',
          );
      } catch (err) {
        if (!controller.signal.aborted) setStatus(errorText(err));
      }
    };
    void poll();
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [id, check, demo, declined]);
  return (
    <CheckoutSuccessView
      subscription={subscription}
      declined={declined}
      reason={reason}
      status={id ? status : 'No checkout reference was supplied.'}
      retry={() => {
        setStatus('Checking subscription…');
        setCheck((n) => n + 1);
      }}
      demo={demo}
    />
  );
}
export function SimulatedCheckoutPage({ id }: { id: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <ScreenState title="Simulated Stripe Checkout">
      <p className="mb-4">
        This local simulator does not collect a card or charge money. Completing
        this checkout sends signed simulation events to the billing API and adds
        an invoice to this workspace.
      </p>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          setBusy(true);
          setError('');
          try {
            navigateExternal((await api.completeDemo(id)).url);
          } catch (err) {
            setError(errorText(err));
            setBusy(false);
          }
        }}
      >
        <ActionButton disabled={busy}>
          {busy ? 'Completing…' : 'Complete simulated payment'}
        </ActionButton>
      </form>
      <a
        className="mt-4 inline-block text-primary underline"
        href="/billing/cancel"
      >
        Cancel checkout
      </a>
      {error && (
        <p role="alert" className="mt-4 text-error">
          {error}
        </p>
      )}
    </ScreenState>
  );
}

import { useState } from 'react';
import { api } from '../../api/client';
import { ScreenState } from '../../components/screen-state';
import { errorText, useResource } from '../../components/use-resource';
import type { WorkspaceViewProps } from '../../components/workspace';
import { navigateExternal } from '../billing/format';
import { OverviewView } from './overview.view';

async function load() {
  const [subscription, entitlements, invoices, payments] = await Promise.all([
    api.subscription(),
    api.entitlements(),
    api.invoices(undefined, undefined, 4),
    api.lastPayment(),
  ]);
  return {
    subscription,
    entitlements,
    invoices: invoices.data,
    lastPayment: payments.data[0] ?? null,
    retryAt:
      invoices.data.find((i) => i.nextPaymentAttempt)?.nextPaymentAttempt ??
      null,
  };
}
export function OverviewPage(p: WorkspaceViewProps) {
  const { data, error, reload } = useResource(load);
  const [notice, setNotice] = useState('');
  const [dismissed, setDismissed] = useState(false);
  const [busy, setBusy] = useState(false);
  async function action(fn: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setNotice('');
    try {
      await fn();
    } catch (err) {
      setNotice(errorText(err));
    } finally {
      setBusy(false);
    }
  }
  if (error || !data)
    return (
      <ScreenState
        title={error ? 'Could not load overview' : 'Loading overview…'}
      >
        {error && (
          <>
            <p>{error}</p>
            <button className="text-primary underline mt-3" onClick={reload}>
              Try again
            </button>
          </>
        )}
      </ScreenState>
    );
  return (
    <OverviewView
      {...p}
      {...data}
      notice={notice}
      dismissed={dismissed}
      busy={busy}
      dismiss={() => setDismissed(true)}
      resend={() =>
        void action(async () => {
          await api.resendEmail();
          setNotice(
            p.demo
              ? 'Verification link sent to the local API log.'
              : 'Verification email requested.',
          );
        })
      }
      portal={() =>
        void action(async () => {
          navigateExternal((await api.portal()).url);
        })
      }
      openInvoice={(id) =>
        window.location.assign(`/invoices/${encodeURIComponent(id)}`)
      }
    />
  );
}

import { useEffect, useState } from 'react';
import { api, ApiError } from '../../api/client';
import type { InvitationPreview } from '../../api/contracts';
import { errorText } from '../../components/use-resource';
import { AcceptInvitationView } from './accept-invitation.view';

export function AcceptInvitationPage() {
  const token = new URLSearchParams(window.location.search).get('token') ?? '';
  const [preview, setPreview] = useState<InvitationPreview | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'invalid'>(
    'loading',
  );
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!token) {
      setState('invalid');
      return;
    }
    let live = true;
    api.previewInvitation(token).then(
      (result) => {
        if (!live) return;
        setPreview(result);
        setState('ready');
      },
      () => {
        if (live) setState('invalid');
      },
    );
    return () => {
      live = false;
    };
  }, [token]);
  return (
    <AcceptInvitationView
      state={state}
      preview={preview}
      error={error}
      busy={busy}
      accept={async (name, password) => {
        setBusy(true);
        setError('');
        try {
          await api.acceptInvitation({ token, name, password });
          window.location.assign('/overview');
        } catch (err) {
          setError(
            err instanceof ApiError && err.body.code === 'PLAN_LIMIT_REACHED'
              ? 'This workspace has no free seats right now. Ask your administrator to free a seat.'
              : errorText(err),
          );
          setBusy(false);
        }
      }}
    />
  );
}

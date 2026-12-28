import { useCallback, useState } from 'react';
import { api } from '../../api/client';
import type { Me, MfaSetup } from '../../api/contracts';
import { ScreenState } from '../../components/screen-state';
import { errorText, useResource } from '../../components/use-resource';
import type { WorkspaceViewProps } from '../../components/workspace';
import { SecurityView } from './security.view';

export function SecurityPage(p: WorkspaceViewProps) {
  const load = useCallback(() => api.me(), []);
  const me = useResource<Me>(load);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [setup, setSetup] = useState<MfaSetup | null>(null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const run = async (key: string, task: () => Promise<string>) => {
    setBusy(key);
    setError('');
    setNotice('');
    try {
      setNotice(await task());
      me.reload();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy('');
    }
  };
  if (me.error)
    return (
      <ScreenState title="Could not load your account">
        <p>{me.error}</p>
        <button className="text-primary underline" onClick={me.reload}>
          Try again
        </button>
      </ScreenState>
    );
  if (!me.data) return <ScreenState title="Loading your account…" />;
  return (
    <SecurityView
      {...p}
      me={me.data}
      notice={notice}
      error={error}
      busy={busy}
      setup={setup}
      recoveryCodes={recoveryCodes}
      clearRecoveryCodes={() => setRecoveryCodes(null)}
      dismiss={() => {
        setNotice('');
        setError('');
      }}
      saveName={(name) =>
        run('profile', async () => {
          await api.updateProfile(name);
          return 'Your name is updated.';
        })
      }
      changeEmail={(newEmail, password) =>
        run(
          'email',
          async () => (await api.changeEmail(newEmail, password)).message,
        )
      }
      changePassword={(current, next) =>
        run('password', async () => {
          await api.changePassword(current, next);
          setTimeout(() => window.location.assign('/login'), 2500);
          return 'Password changed. Every session is signed out; sign in again with the new password.';
        })
      }
      startMfa={() =>
        run('mfa-setup', async () => {
          setSetup(await api.mfaSetup());
          return '';
        })
      }
      cancelMfa={() => setSetup(null)}
      enableMfa={async (password, code) => {
        setBusy('mfa-enable');
        setError('');
        try {
          const result = await api.mfaEnable(password, code);
          setSetup(null);
          setRecoveryCodes(result.recoveryCodes);
          setNotice('Two-factor authentication is on.');
          me.reload();
        } catch (err) {
          setError(errorText(err));
        } finally {
          setBusy('');
        }
      }}
      disableMfa={(password, code) =>
        run('mfa-disable', async () => {
          await api.mfaDisable(password, code);
          return 'Two-factor authentication is off.';
        })
      }
      regenerate={(code) =>
        run('mfa-codes', async () => {
          const result = await api.mfaRecoveryCodes(code);
          setRecoveryCodes(result.recoveryCodes);
          return 'New recovery codes generated. The old ones no longer work.';
        })
      }
      signOutOthers={() =>
        run('sessions', async () => {
          await api.logoutOthers();
          return 'Every other device is signed out.';
        })
      }
      resendVerification={() =>
        run('verify', async () => {
          await api.resendEmail();
          return 'A new verification link is on its way.';
        })
      }
    />
  );
}

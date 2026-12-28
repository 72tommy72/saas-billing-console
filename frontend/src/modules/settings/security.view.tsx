// Layout and utility classes follow the supplied Stitch account security screen.
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import QRCode from 'qrcode';
import type { Me, MfaSetup } from '../../api/contracts';
import { BillingDialog } from '../billing/billing-dialog';
import { WorkspaceShell } from '../../components/workspace-shell';
import type { WorkspaceViewProps } from '../../components/workspace';

interface Props extends WorkspaceViewProps {
  me: Me;
  notice: string;
  error: string;
  busy: string;
  setup: MfaSetup | null;
  recoveryCodes: string[] | null;
  clearRecoveryCodes: () => void;
  dismiss: () => void;
  saveName: (name: string) => void;
  changeEmail: (newEmail: string, password: string) => void;
  changePassword: (current: string, next: string) => void;
  startMfa: () => void;
  cancelMfa: () => void;
  enableMfa: (password: string, code: string) => void;
  disableMfa: (password: string, code: string) => void;
  regenerate: (code: string) => void;
  signOutOthers: () => void;
  resendVerification: () => void;
}
function requirements(password: string, current: string) {
  return [
    { label: '8+ characters', met: password.length >= 8 },
    { label: 'Contains a letter', met: /[A-Za-z]/.test(password) },
    { label: 'Contains a number', met: /\d/.test(password) },
    {
      label: 'Different from current password',
      met: password.length > 0 && password !== current,
    },
  ];
}
export function SecurityView(p: Props) {
  const [name, setName] = useState(p.me.name ?? '');
  const [emailOpen, setEmailOpen] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [emailPassword, setEmailPassword] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [codeDialog, setCodeDialog] = useState<'disable' | 'regenerate' | null>(
    null,
  );
  const [codePassword, setCodePassword] = useState('');
  const [code, setCode] = useState('');
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [qr, setQr] = useState('');
  const [setupPassword, setSetupPassword] = useState('');
  const [setupCode, setSetupCode] = useState('');
  const [setupError, setSetupError] = useState('');

  useEffect(() => {
    if (!p.setup) {
      setQr('');
      return;
    }
    let live = true;
    void QRCode.toDataURL(p.setup.otpauthUrl, { margin: 1, width: 180 }).then(
      (url) => {
        if (live) setQr(url);
      },
    );
    return () => {
      live = false;
    };
  }, [p.setup]);

  const checks = requirements(newPassword, currentPassword);
  function submitPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (newPassword !== confirmPassword) {
      setPasswordError('The new passwords do not match.');
      return;
    }
    if (!checks.every((check) => check.met)) {
      setPasswordError('The new password does not meet every requirement.');
      return;
    }
    setPasswordError('');
    p.changePassword(currentPassword, newPassword);
  }
  return (
    <WorkspaceShell {...p} active="security">
      <div className="max-w-7xl mx-auto px-space-lg py-space-lg flex flex-col gap-space-lg">
        <div className="flex flex-col gap-space-sm lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h1 className="font-page-title text-page-title text-on-surface">
              {'My account & security'}
            </h1>
            <p className="font-body-dense text-body-dense text-on-surface-variant">
              {
                'Manage your personal login credentials, multi-factor authentication, and active browser sessions'
              }
            </p>
          </div>
          <span className="inline-flex items-center gap-space-xs px-space-sm py-1 rounded-full bg-surface-container-low font-caption-medium text-caption-medium text-on-surface-variant">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            {'This device is signed in'}
          </span>
        </div>
        <div
          className="flex items-center gap-space-xs p-1 rounded-xl bg-surface-container-low w-full max-w-full overflow-x-auto"
          role="tablist"
          aria-label="Account sections"
        >
          <span className="shrink-0 whitespace-nowrap px-space-sm py-1.5 rounded-lg bg-surface-container-lowest text-primary shadow-sm font-body-medium text-body-medium">
            {'Account details & Access'}
          </span>
          <span
            aria-disabled="true"
            title="Personal API tokens are not exposed by this API"
            className="shrink-0 whitespace-nowrap px-space-sm py-1.5 rounded-lg font-body-medium text-body-medium text-on-surface-variant/50 cursor-not-allowed"
          >
            {'API tokens'}
          </span>
          <span
            aria-disabled="true"
            title="Notification preferences are not exposed by this API"
            className="shrink-0 whitespace-nowrap px-space-sm py-1.5 rounded-lg font-body-medium text-body-medium text-on-surface-variant/50 cursor-not-allowed"
          >
            {'Notifications'}
          </span>
        </div>
        {p.notice && (
          <p
            role="status"
            className="rounded-lg bg-emerald-50 text-emerald-800 px-space-md py-space-sm font-body-dense text-body-dense"
          >
            {p.notice}
          </p>
        )}
        {p.error && (
          <p
            role="alert"
            className="rounded-lg bg-error-container text-on-error-container px-space-md py-space-sm font-body-dense text-body-dense"
          >
            {p.error}
          </p>
        )}

        <div className="grid grid-cols-1 xl:grid-cols-3 gap-space-lg items-start">
          <div className="xl:col-span-2 flex flex-col gap-space-lg">
            <section className="bg-surface-container-lowest rounded-xl shadow-sm p-space-lg flex flex-col gap-space-md">
              <div className="flex items-start gap-space-md">
                <span className="w-12 h-12 rounded-full bg-primary text-on-primary flex items-center justify-center font-section-title text-section-title">
                  {(p.me.name ?? p.me.email).slice(0, 2).toUpperCase()}
                </span>
                <div className="flex-1">
                  <div className="flex flex-wrap items-center gap-space-xs">
                    <h2 className="font-section-title text-section-title text-on-surface">
                      {p.me.name ?? p.me.email}
                    </h2>
                    <span className="px-space-sm py-0.5 rounded-full bg-primary-fixed text-on-primary-fixed-variant font-caption-medium text-caption-medium">
                      {p.me.role === 'USER' ? 'Member' : 'Admin'}
                    </span>
                  </div>
                  <p className="font-caption text-caption text-on-surface-variant">
                    {`${p.me.company.name} · ${p.me.role === 'USER' ? 'Member' : 'Admin'} access`}
                  </p>
                </div>
              </div>
              {!p.me.emailVerified && (
                <div className="rounded-lg bg-secondary-container/50 px-space-md py-space-sm flex flex-col gap-space-xs sm:flex-row sm:items-center sm:justify-between">
                  <p className="font-caption text-caption text-on-surface-variant">
                    {
                      'Your sign-in email is not verified yet. Check your inbox for the link.'
                    }
                  </p>
                  <button
                    type="button"
                    className="font-caption-medium text-caption-medium text-primary underline"
                    onClick={p.resendVerification}
                    disabled={p.busy === 'verify'}
                  >
                    {'Resend verification email'}
                  </button>
                </div>
              )}
              <form
                className="flex flex-col gap-space-xs"
                onSubmit={(event) => {
                  event.preventDefault();
                  p.saveName(name.trim());
                }}
              >
                <label
                  className="font-label-default text-label-default text-on-surface"
                  htmlFor="account-name"
                >
                  {'Full name'}
                </label>
                <div className="flex flex-col gap-space-sm sm:flex-row">
                  <input
                    id="account-name"
                    className="h-10 flex-1 px-space-sm rounded-lg bg-surface-container-low border border-surface-container-highest font-body-dense text-body-dense outline-none focus:border-primary"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                  />
                  <button
                    type="submit"
                    disabled={
                      p.busy === 'profile' || name.trim() === (p.me.name ?? '')
                    }
                    className="h-10 px-space-md rounded-lg bg-surface-container-low font-body-medium text-body-medium text-on-surface disabled:opacity-50 sm:w-auto"
                  >
                    {'Save'}
                  </button>
                </div>
              </form>
              <div className="flex flex-col gap-space-xs">
                <span className="font-label-default text-label-default text-on-surface">
                  {'Sign-in email'}
                </span>
                <div className="flex flex-wrap items-center justify-between gap-space-sm rounded-lg bg-surface-container-low px-space-sm py-space-sm">
                  <span className="inline-flex items-center gap-space-sm font-body-medium text-body-medium text-on-surface break-all">
                    {p.me.email}
                    {p.me.emailVerified && (
                      <span className="px-space-sm py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-caption-medium text-caption-medium">
                        {'Verified'}
                      </span>
                    )}
                  </span>
                  <button
                    type="button"
                    className="font-body-medium text-body-medium text-primary hover:underline"
                    onClick={() => setEmailOpen((open) => !open)}
                  >
                    {'Change email'}
                  </button>
                </div>
                {emailOpen && (
                  <form
                    className="flex flex-col gap-space-sm rounded-lg border border-surface-container-highest p-space-sm"
                    onSubmit={(event) => {
                      event.preventDefault();
                      p.changeEmail(newEmail.trim(), emailPassword);
                      setEmailPassword('');
                    }}
                  >
                    <label className="flex flex-col gap-space-xs">
                      <span className="font-caption text-caption text-on-surface-variant">
                        {'New email address'}
                      </span>
                      <input
                        required
                        type="email"
                        className="h-10 px-space-sm rounded-lg bg-surface-container-low border border-surface-container-highest font-body-dense text-body-dense outline-none focus:border-primary"
                        value={newEmail}
                        onChange={(event) => setNewEmail(event.target.value)}
                      />
                    </label>
                    <label className="flex flex-col gap-space-xs">
                      <span className="font-caption text-caption text-on-surface-variant">
                        {'Confirm with your password'}
                      </span>
                      <input
                        required
                        type="password"
                        autoComplete="current-password"
                        className="h-10 px-space-sm rounded-lg bg-surface-container-low border border-surface-container-highest font-body-dense text-body-dense outline-none focus:border-primary"
                        value={emailPassword}
                        onChange={(event) =>
                          setEmailPassword(event.target.value)
                        }
                      />
                    </label>
                    <div className="flex justify-end gap-space-sm">
                      <button
                        type="button"
                        className="h-9 px-space-sm rounded-lg font-body-medium text-body-medium text-on-surface-variant"
                        onClick={() => setEmailOpen(false)}
                      >
                        {'Cancel'}
                      </button>
                      <button
                        type="submit"
                        disabled={p.busy === 'email'}
                        className="h-9 px-space-md rounded-lg bg-primary text-on-primary font-body-medium text-body-medium disabled:opacity-60"
                      >
                        {'Send confirmation link'}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </section>

            <section className="bg-surface-container-lowest rounded-xl shadow-sm p-space-lg flex flex-col gap-space-md">
              <div className="flex items-start justify-between gap-space-sm">
                <div className="flex items-start gap-space-sm">
                  <span className="w-9 h-9 rounded-lg bg-secondary-container text-primary flex items-center justify-center">
                    <span className="material-symbols-outlined text-[20px]">
                      {'shield'}
                    </span>
                  </span>
                  <div>
                    <h2 className="font-section-title text-section-title text-on-surface">
                      {'Two-factor authentication'}
                    </h2>
                    <p className="font-body-dense text-body-dense text-on-surface-variant">
                      {
                        'Protect your account with a code from an authenticator app (Google Authenticator, 1Password, Authy) each time you log in.'
                      }
                    </p>
                  </div>
                </div>
                <span
                  className={
                    'px-space-sm py-0.5 rounded-full font-caption-medium text-caption-medium ' +
                    (p.me.mfaEnabled
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-surface-container text-on-surface-variant')
                  }
                >
                  {p.me.mfaEnabled ? 'On' : 'Off'}
                </span>
              </div>
              {p.me.mfaEnabled ? (
                <div className="rounded-lg bg-surface-container-low px-space-md py-space-sm flex flex-col gap-space-sm sm:flex-row sm:items-center sm:justify-between">
                  <p className="font-body-dense text-body-dense text-on-surface">
                    {
                      'Authenticator app configured. Recovery codes are the only backup.'
                    }
                  </p>
                  <div className="flex items-center gap-space-sm">
                    <button
                      type="button"
                      className="h-9 px-space-sm rounded-lg bg-surface-container-lowest font-body-medium text-body-medium text-on-surface"
                      onClick={() => setCodeDialog('regenerate')}
                    >
                      {'Regenerate recovery codes'}
                    </button>
                    <button
                      type="button"
                      className="h-9 px-space-sm rounded-lg font-body-medium text-body-medium text-error hover:bg-error-container"
                      onClick={() => setCodeDialog('disable')}
                    >
                      {'Turn off'}
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  className="h-10 w-fit px-space-lg rounded-lg bg-primary text-on-primary font-body-medium text-body-medium inline-flex items-center gap-space-xs disabled:opacity-60"
                  onClick={p.startMfa}
                  disabled={p.busy === 'mfa-setup'}
                >
                  <span className="material-symbols-outlined text-[18px]">
                    {'qr_code_2'}
                  </span>
                  {'Set up two-factor'}
                </button>
              )}
            </section>

            <section className="bg-surface-container-lowest rounded-xl shadow-sm p-space-lg flex flex-col gap-space-md">
              <div className="flex items-center justify-between">
                <h2 className="font-section-title text-section-title text-on-surface">
                  {'Sessions'}
                </h2>
                <span className="font-caption text-caption text-on-surface-variant">
                  {'1 active session'}
                </span>
              </div>
              <div className="rounded-lg bg-surface-container-low px-space-md py-space-sm flex items-center justify-between gap-space-sm">
                <div className="flex items-center gap-space-sm">
                  <span className="w-9 h-9 rounded-lg bg-surface-container-lowest text-secondary flex items-center justify-center">
                    <span className="material-symbols-outlined text-[18px]">
                      {'computer'}
                    </span>
                  </span>
                  <div>
                    <p className="font-body-medium text-body-medium text-on-surface inline-flex items-center gap-space-xs">
                      {'This browser'}
                      <span className="px-space-sm py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-caption-medium text-caption-medium">
                        {'This device'}
                      </span>
                    </p>
                    <p className="font-caption text-caption text-on-surface-variant">
                      {
                        'Active now · session tokens are held by the console gateway'
                      }
                    </p>
                  </div>
                </div>
              </div>
              <button
                type="button"
                className="w-fit inline-flex items-center gap-space-xs font-body-medium text-body-medium text-error hover:underline"
                onClick={() => setConfirmSignOut(true)}
              >
                <span className="material-symbols-outlined text-[18px]">
                  {'logout'}
                </span>
                {'Sign out all other devices'}
              </button>
            </section>
          </div>

          <div className="flex flex-col gap-space-lg">
            <section className="bg-surface-container-lowest rounded-xl shadow-sm p-space-lg flex flex-col gap-space-md">
              <div className="flex items-center gap-space-sm">
                <span className="w-9 h-9 rounded-lg bg-secondary-container text-primary flex items-center justify-center">
                  <span className="material-symbols-outlined text-[20px]">
                    {'key'}
                  </span>
                </span>
                <h2 className="font-section-title text-section-title text-on-surface">
                  {'Change password'}
                </h2>
              </div>
              <form
                className="flex flex-col gap-space-sm"
                onSubmit={submitPassword}
              >
                <label className="flex flex-col gap-space-xs">
                  <span className="font-caption text-caption text-on-surface-variant">
                    {'Current password'}
                  </span>
                  <input
                    required
                    type="password"
                    autoComplete="current-password"
                    className="h-10 px-space-sm rounded-lg bg-surface-container-low border border-surface-container-highest font-body-dense text-body-dense outline-none focus:border-primary"
                    value={currentPassword}
                    onChange={(event) => setCurrentPassword(event.target.value)}
                  />
                </label>
                <label className="flex flex-col gap-space-xs">
                  <span className="font-caption text-caption text-on-surface-variant">
                    {'New password'}
                  </span>
                  <input
                    required
                    type="password"
                    autoComplete="new-password"
                    className="h-10 px-space-sm rounded-lg bg-surface-container-low border border-surface-container-highest font-body-dense text-body-dense outline-none focus:border-primary"
                    value={newPassword}
                    onChange={(event) => setNewPassword(event.target.value)}
                  />
                </label>
                <ul className="rounded-lg bg-surface-container-low p-space-sm flex flex-col gap-1">
                  {checks.map((check) => (
                    <li
                      key={check.label}
                      className={`font-caption text-caption inline-flex items-center gap-1.5 ${check.met ? 'text-emerald-700' : 'text-on-surface-variant'}`}
                    >
                      <span className="material-symbols-outlined text-[14px]">
                        {check.met ? 'check_circle' : 'radio_button_unchecked'}
                      </span>
                      {check.label}
                    </li>
                  ))}
                </ul>
                <label className="flex flex-col gap-space-xs">
                  <span className="font-caption text-caption text-on-surface-variant">
                    {'Confirm new password'}
                  </span>
                  <input
                    required
                    type="password"
                    autoComplete="new-password"
                    className="h-10 px-space-sm rounded-lg bg-surface-container-low border border-surface-container-highest font-body-dense text-body-dense outline-none focus:border-primary"
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                  />
                </label>
                {passwordError && (
                  <p
                    role="alert"
                    className="font-caption text-caption text-error"
                  >
                    {passwordError}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={p.busy === 'password'}
                  className="h-10 rounded-lg bg-primary text-on-primary font-body-medium text-body-medium disabled:opacity-60"
                >
                  {'Update password'}
                </button>
                <p className="font-caption text-caption text-on-surface-variant">
                  {
                    'Changing your password signs you out on all devices, including this one.'
                  }
                </p>
              </form>
            </section>
            <section className="bg-surface-container-lowest rounded-xl shadow-sm p-space-lg flex flex-col gap-space-sm">
              <h2 className="font-section-title text-section-title text-on-surface">
                {'Compliance & audit status'}
              </h2>
              <div className="rounded-lg bg-surface-container-low px-space-md py-space-sm">
                <p className="font-body-medium text-body-medium text-on-surface inline-flex items-center gap-space-xs">
                  <span className="material-symbols-outlined text-[18px] text-primary">
                    {'verified'}
                  </span>
                  {'Security events recorded'}
                </p>
                <p className="font-caption text-caption text-on-surface-variant">
                  {
                    'Password changes, 2FA changes and email changes are written to the audit log.'
                  }
                </p>
              </div>
              <a
                className="font-body-medium text-body-medium text-primary hover:underline"
                href="/audit-log"
              >
                {'View the audit log'}
              </a>
            </section>
          </div>
        </div>
      </div>

      {p.setup && (
        <BillingDialog
          title="Set up two-factor authentication"
          subtitle="Scan the code with your authenticator app, then confirm with a 6-digit code."
          onClose={p.cancelMfa}
          actions={
            <>
              <button
                type="button"
                className="h-10 px-space-md rounded-lg font-body-medium text-body-medium text-on-surface-variant"
                onClick={p.cancelMfa}
              >
                {'Cancel'}
              </button>
              <button
                type="submit"
                form="mfa-enable-form"
                disabled={p.busy === 'mfa-enable'}
                className="h-10 px-space-lg rounded-lg bg-primary text-on-primary font-body-medium text-body-medium disabled:opacity-60"
              >
                {'Turn on two-factor'}
              </button>
            </>
          }
        >
          <div className="flex flex-col gap-space-sm items-center">
            {qr ? (
              <img
                src={qr}
                alt="Two-factor setup QR code"
                width={180}
                height={180}
                className="rounded-lg bg-surface-container-lowest p-2 border border-surface-container-highest"
              />
            ) : (
              <div className="w-[180px] h-[180px] rounded-lg bg-surface-container-low animate-pulse" />
            )}
            <p className="font-caption text-caption text-on-surface-variant text-center">
              {'Cannot scan? Enter this key in your app:'}
            </p>
            <code className="font-mono-data text-[12px] break-all rounded-lg bg-surface-container-low px-space-sm py-space-xs text-on-surface">
              {p.setup.secret}
            </code>
          </div>
          <form
            id="mfa-enable-form"
            className="flex flex-col gap-space-sm"
            onSubmit={(event) => {
              event.preventDefault();
              if (setupCode.replace(/\D/g, '').length !== 6) {
                setSetupError('Enter the 6-digit code from your app.');
                return;
              }
              setSetupError('');
              p.enableMfa(setupPassword, setupCode);
            }}
          >
            <label className="flex flex-col gap-space-xs">
              <span className="font-caption text-caption text-on-surface-variant">
                {'Your password'}
              </span>
              <input
                required
                type="password"
                autoComplete="current-password"
                className="h-10 px-space-sm rounded-lg bg-surface-container-low border border-surface-container-highest font-body-dense text-body-dense outline-none focus:border-primary"
                value={setupPassword}
                onChange={(event) => setSetupPassword(event.target.value)}
              />
            </label>
            <label className="flex flex-col gap-space-xs">
              <span className="font-caption text-caption text-on-surface-variant">
                {'6-digit code'}
              </span>
              <input
                required
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                className="h-10 px-space-sm rounded-lg bg-surface-container-low border border-surface-container-highest font-mono-data text-body-dense outline-none focus:border-primary tracking-[0.4em]"
                value={setupCode}
                onChange={(event) => setSetupCode(event.target.value)}
              />
            </label>
            {setupError && (
              <p role="alert" className="font-caption text-caption text-error">
                {setupError}
              </p>
            )}
          </form>
        </BillingDialog>
      )}

      {p.recoveryCodes && (
        <BillingDialog
          title="Save your recovery codes"
          subtitle="Each code works once. They are shown only now."
          onClose={p.clearRecoveryCodes}
          actions={
            <button
              type="button"
              className="h-10 px-space-lg rounded-lg bg-primary text-on-primary font-body-medium text-body-medium"
              onClick={p.clearRecoveryCodes}
            >
              {'I saved them'}
            </button>
          }
        >
          <div className="grid grid-cols-2 gap-space-xs rounded-lg bg-surface-container-low p-space-sm">
            {p.recoveryCodes.map((entry) => (
              <code
                key={entry}
                className="font-mono-data text-[13px] text-on-surface"
              >
                {entry}
              </code>
            ))}
          </div>
          <button
            type="button"
            className="font-caption-medium text-caption-medium text-primary underline w-fit"
            onClick={() => {
              void navigator.clipboard?.writeText(p.recoveryCodes!.join('\n'));
            }}
          >
            {'Copy codes'}
          </button>
        </BillingDialog>
      )}

      {codeDialog && (
        <BillingDialog
          title={
            codeDialog === 'disable'
              ? 'Turn off two-factor authentication'
              : 'Regenerate recovery codes'
          }
          subtitle="Confirm with your password and a code from your authenticator app."
          destructive={codeDialog === 'disable'}
          onClose={() => {
            setCodeDialog(null);
            setCode('');
            setCodePassword('');
          }}
          actions={
            <>
              <button
                type="button"
                className="h-10 px-space-md rounded-lg font-body-medium text-body-medium text-on-surface-variant"
                onClick={() => {
                  setCodeDialog(null);
                  setCode('');
                  setCodePassword('');
                }}
              >
                {'Cancel'}
              </button>
              <button
                type="button"
                className={
                  'h-10 px-space-md rounded-lg font-body-medium text-body-medium text-on-primary ' +
                  (codeDialog === 'disable' ? 'bg-error' : 'bg-primary')
                }
                onClick={() => {
                  if (codeDialog === 'disable')
                    p.disableMfa(codePassword, code);
                  else p.regenerate(code);
                  setCodeDialog(null);
                  setCode('');
                  setCodePassword('');
                }}
              >
                {codeDialog === 'disable' ? 'Turn off' : 'Regenerate'}
              </button>
            </>
          }
        >
          <form
            className="flex flex-col gap-space-sm"
            onSubmit={(event) => event.preventDefault()}
          >
            <label className="flex flex-col gap-space-xs">
              <span className="font-caption text-caption text-on-surface-variant">
                {'Your password'}
              </span>
              <input
                type="password"
                autoComplete="current-password"
                className="h-10 px-space-sm rounded-lg bg-surface-container-low border border-surface-container-highest font-body-dense text-body-dense outline-none focus:border-primary"
                value={codePassword}
                onChange={(event) => setCodePassword(event.target.value)}
              />
            </label>
            <label className="flex flex-col gap-space-xs">
              <span className="font-caption text-caption text-on-surface-variant">
                {'Authenticator code'}
              </span>
              <input
                inputMode="numeric"
                maxLength={6}
                className="h-10 px-space-sm rounded-lg bg-surface-container-low border border-surface-container-highest font-mono-data text-body-dense outline-none focus:border-primary tracking-[0.4em]"
                value={code}
                onChange={(event) => setCode(event.target.value)}
              />
            </label>
          </form>
        </BillingDialog>
      )}

      {confirmSignOut && (
        <BillingDialog
          title="Terminate other sessions?"
          subtitle="Every other browser and app will be signed out immediately. You will remain signed in here."
          destructive
          onClose={() => setConfirmSignOut(false)}
          actions={
            <>
              <button
                type="button"
                className="h-10 px-space-md rounded-lg font-body-medium text-body-medium text-on-surface-variant"
                onClick={() => setConfirmSignOut(false)}
              >
                {'Cancel'}
              </button>
              <button
                type="button"
                className="h-10 px-space-md rounded-lg bg-error text-on-error font-body-medium text-body-medium"
                onClick={() => {
                  p.signOutOthers();
                  setConfirmSignOut(false);
                }}
              >
                {'Confirm sign out'}
              </button>
            </>
          }
        >
          <p className="font-body-dense text-body-dense text-on-surface-variant">
            {'Your current session keeps working with a freshly issued token.'}
          </p>
        </BillingDialog>
      )}
    </WorkspaceShell>
  );
}

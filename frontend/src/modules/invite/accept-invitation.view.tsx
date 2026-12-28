// Layout and utility classes follow the supplied Stitch accept invitation screen.
import { useState } from 'react';
import type { FormEvent } from 'react';
import type { InvitationPreview } from '../../api/contracts';
import { date } from '../billing/format';

function Aside() {
  return (
    <aside className="relative hidden lg:flex lg:w-[45%] flex-col justify-between overflow-hidden bg-gradient-to-br from-[#4338CA] via-primary to-[#312E81] p-space-2xl text-on-primary auth-brand-panel">
      <div className="relative z-10 flex items-center gap-space-sm auth-brand-mark">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15">
          <span className="material-symbols-outlined text-[24px] text-on-primary">
            {'credit_card'}
          </span>
        </div>
        <div className="flex flex-col">
          <span className="font-display-title text-card-title text-on-primary">
            {'Billing Console'}
          </span>
          <span className="font-caption text-caption text-primary-fixed-dim uppercase tracking-wider">
            {'Enterprise subscriptions'}
          </span>
        </div>
      </div>
      <div className="relative z-10 max-w-lg space-y-space-md">
        <span className="inline-flex items-center gap-space-xs rounded-full bg-white/10 px-space-sm py-1 font-caption-medium text-caption-medium">
          {'Fiduciary infrastructure'}
        </span>
        <h1 className="font-display-title text-display-title text-on-primary tracking-tight">
          {'Operational certainty for recurring revenue.'}
        </h1>
        <p className="font-body-default text-body-default text-primary-fixed-dim">
          {
            'Enterprise-grade billing engine engineered for financial precision, automated ledger reconciliation, and strict transactional resilience.'
          }
        </p>
      </div>
      <div className="relative z-10 flex items-center gap-space-md font-caption text-caption text-primary-fixed-dim">
        <span>{'Encrypted in transit'}</span>
        <span>{'·'}</span>
        <span>{'Least-privilege access'}</span>
        <span>{'·'}</span>
        <span>{'Every change audited'}</span>
      </div>
    </aside>
  );
}
export function AcceptInvitationView({
  state,
  preview,
  error,
  busy,
  accept,
}: {
  state: 'loading' | 'ready' | 'invalid';
  preview: InvitationPreview | null;
  error: string;
  busy: boolean;
  accept: (name: string, password: string) => void;
}) {
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const checks = [
    { label: 'At least 8 characters', met: password.length >= 8 },
    { label: 'Contains a letter', met: /[A-Za-z]/.test(password) },
    { label: 'Contains a number', met: /\d/.test(password) },
  ];
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    accept(name.trim() || (preview?.name ?? ''), password);
  }
  return (
    <div className="min-h-screen bg-background font-body-default text-on-surface">
      <div className="flex flex-col lg:flex-row auth-shell">
        <Aside />
        <div className="flex w-full flex-1 flex-col justify-center bg-background px-margin-mobile py-space-xl sm:px-gutter lg:w-[55%] lg:px-space-2xl">
          <div className="mx-auto flex w-full max-w-[440px] flex-col gap-space-md">
            <span className="inline-flex items-center gap-space-xs self-start rounded-full bg-secondary-container/60 px-space-sm py-1 font-caption-medium text-caption-medium text-on-surface-variant">
              <span className="material-symbols-outlined text-[14px] text-primary">
                {'group_add'}
              </span>
              {'Team onboarding'}
            </span>
            {state === 'loading' && (
              <section className="rounded-xl bg-surface-container-lowest p-space-lg shadow-sm">
                <p className="font-body-dense text-body-dense text-on-surface-variant">
                  {'Checking your invitation link…'}
                </p>
              </section>
            )}
            {state === 'invalid' && (
              <section className="rounded-xl bg-surface-container-lowest p-space-lg shadow-sm flex flex-col items-center text-center gap-space-sm">
                <span className="w-12 h-12 rounded-full bg-error-container text-error flex items-center justify-center">
                  <span className="material-symbols-outlined text-[24px]">
                    {'link_off'}
                  </span>
                </span>
                <h1 className="font-page-title text-page-title text-on-surface">
                  {"This invitation can't be used"}
                </h1>
                <p className="font-body-dense text-body-dense text-on-surface-variant">
                  {
                    'It may have expired, been revoked, already been used, or a newer invitation was sent. Ask your administrator to send a new one.'
                  }
                </p>
                <a
                  className="mt-space-sm h-10 w-full rounded-lg bg-surface-container-low font-body-medium text-body-medium text-on-surface inline-flex items-center justify-center"
                  href="/login"
                >
                  {'Go to log in'}
                </a>
              </section>
            )}
            {state === 'ready' && preview && (
              <section className="rounded-xl bg-surface-container-lowest p-space-lg shadow-sm flex flex-col gap-space-md">
                <div className="flex flex-col items-center text-center gap-space-xs">
                  <span className="w-12 h-12 rounded-full bg-primary text-on-primary flex items-center justify-center font-section-title text-section-title">
                    {preview.companyName.slice(0, 1).toUpperCase()}
                  </span>
                  <h1 className="font-page-title text-page-title text-on-surface">
                    {`Join ${preview.companyName}`}
                  </h1>
                  <p className="font-body-dense text-body-dense text-on-surface-variant">
                    {`${preview.invitedByName ?? 'An administrator'} invited you to Billing Console as ${preview.role === 'ADMIN' ? 'an Admin' : 'a Member'}.`}
                  </p>
                  <p className="font-caption text-caption text-on-surface-variant">
                    {`Link expires ${date(preview.expiresAt)}`}
                  </p>
                </div>
                <form className="flex flex-col gap-space-sm" onSubmit={submit}>
                  <label className="flex flex-col gap-space-xs">
                    <span className="font-caption text-caption text-on-surface-variant">
                      {'Work email'}
                    </span>
                    <input
                      readOnly
                      value={preview.email}
                      className="h-10 px-space-sm rounded-lg bg-surface-container border border-surface-container-highest font-body-dense text-body-dense text-on-surface-variant"
                    />
                    <span className="font-caption text-caption text-on-surface-variant">
                      {
                        'This invitation is bound to this specific corporate address.'
                      }
                    </span>
                  </label>
                  <label className="flex flex-col gap-space-xs">
                    <span className="font-caption text-caption text-on-surface-variant">
                      {'Full name'}
                    </span>
                    <input
                      required
                      minLength={2}
                      placeholder={preview.name ?? 'e.g. Alex Morgan'}
                      className="h-10 px-space-sm rounded-lg bg-surface-container-low border border-surface-container-highest font-body-dense text-body-dense outline-none focus:border-primary"
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                    />
                  </label>
                  <label className="flex flex-col gap-space-xs">
                    <span className="flex items-center justify-between">
                      <span className="font-caption text-caption text-on-surface-variant">
                        {'Choose password'}
                      </span>
                      <span className="font-caption text-caption text-on-surface-variant">
                        {'Min. 8 characters'}
                      </span>
                    </span>
                    <span className="relative">
                      <input
                        required
                        type={show ? 'text' : 'password'}
                        autoComplete="new-password"
                        className="h-10 w-full px-space-sm rounded-lg bg-surface-container-low border border-surface-container-highest font-body-dense text-body-dense outline-none focus:border-primary"
                        value={password}
                        onChange={(event) => setPassword(event.target.value)}
                      />
                      <button
                        type="button"
                        className="absolute right-1 top-1 h-8 w-8 rounded text-secondary"
                        aria-label={show ? 'Hide password' : 'Show password'}
                        onClick={() => setShow((value) => !value)}
                      >
                        <span className="material-symbols-outlined text-[18px]">
                          {show ? 'visibility_off' : 'visibility'}
                        </span>
                      </button>
                    </span>
                  </label>
                  <ul className="rounded-lg bg-surface-container-low p-space-sm flex flex-col gap-1">
                    {checks.map((check) => (
                      <li
                        key={check.label}
                        className={`font-caption text-caption inline-flex items-center gap-1.5 ${check.met ? 'text-emerald-700' : 'text-on-surface-variant'}`}
                      >
                        <span className="material-symbols-outlined text-[14px]">
                          {check.met
                            ? 'check_circle'
                            : 'radio_button_unchecked'}
                        </span>
                        {check.label}
                      </li>
                    ))}
                  </ul>
                  {error && (
                    <p
                      role="alert"
                      className="font-caption text-caption text-error"
                    >
                      {error}
                    </p>
                  )}
                  <button
                    type="submit"
                    disabled={busy}
                    className="h-10 rounded-lg bg-primary text-on-primary font-body-medium text-body-medium disabled:opacity-60"
                  >
                    {busy ? 'Joining…' : `Join ${preview.companyName}`}
                  </button>
                  <p className="font-caption text-caption text-on-surface-variant text-center">
                    {
                      'By joining you agree to the Terms of Service and Privacy Policy.'
                    }
                  </p>
                </form>
              </section>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

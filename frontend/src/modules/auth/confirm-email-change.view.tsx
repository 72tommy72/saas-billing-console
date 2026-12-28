// Layout and utility classes follow the supplied Stitch confirm-new-email screen.
import type { FormEventHandler } from 'react';

export function ConfirmEmailChangeView({
  submit,
  busy,
  invalid,
  notice,
  error,
}: {
  submit: FormEventHandler<HTMLFormElement>;
  busy: boolean;
  invalid: boolean;
  notice: string;
  error: string;
}) {
  return (
    <div className="min-h-screen bg-background font-body-default text-on-surface">
      <div className="flex flex-col lg:flex-row auth-shell">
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
            <span>{'SOC2 Type II'}</span>
            <span>{'·'}</span>
            <span>{'PCI-DSS L1'}</span>
            <span>{'·'}</span>
            <span>{'AES-256'}</span>
          </div>
        </aside>
        <div className="flex w-full flex-1 flex-col justify-center bg-background px-margin-mobile py-space-xl sm:px-gutter lg:w-[55%] lg:px-space-2xl auth-scroll">
          <div className="mx-auto flex w-full max-w-[440px] flex-col gap-space-md">
            <span className="inline-flex items-center gap-space-xs self-start rounded-full bg-secondary-container/60 px-space-sm py-1 font-caption-medium text-caption-medium text-on-surface-variant">
              <span className="material-symbols-outlined text-[14px] text-primary">
                {'alternate_email'}
              </span>
              {'Sign-in identity'}
            </span>
            <section className="rounded-xl bg-surface-container-lowest p-space-lg shadow-sm flex flex-col items-center text-center gap-space-sm">
              {notice ? (
                <>
                  <span className="w-12 h-12 rounded-full bg-emerald-50 text-emerald-700 flex items-center justify-center">
                    <span className="material-symbols-outlined text-[24px]">
                      {'check_circle'}
                    </span>
                  </span>
                  <h1 className="font-page-title text-page-title text-on-surface">
                    {'Email updated'}
                  </h1>
                  <p className="font-body-dense text-body-dense text-on-surface-variant">
                    {notice}
                  </p>
                  <a
                    className="mt-space-sm h-10 w-full rounded-lg bg-primary text-on-primary font-body-medium text-body-medium inline-flex items-center justify-center"
                    href="/overview"
                  >
                    {'Continue to workspace'}
                  </a>
                </>
              ) : invalid ? (
                <>
                  <span className="w-12 h-12 rounded-full bg-amber-50 text-amber-700 flex items-center justify-center">
                    <span className="material-symbols-outlined text-[24px]">
                      {'error'}
                    </span>
                  </span>
                  <h1 className="font-page-title text-page-title text-on-surface">
                    {'This link is invalid or has expired'}
                  </h1>
                  <p className="font-body-dense text-body-dense text-on-surface-variant">
                    {
                      'Confirmation links expire, and a password change cancels the pending change. Request the change again from your account settings.'
                    }
                  </p>
                  <a
                    className="mt-space-sm h-10 w-full rounded-lg bg-primary text-on-primary font-body-medium text-body-medium inline-flex items-center justify-center"
                    href="/settings/security"
                  >
                    {'Go to account settings'}
                  </a>
                  <a
                    className="h-10 w-full rounded-lg bg-surface-container-low font-body-medium text-body-medium text-on-surface inline-flex items-center justify-center"
                    href="/login"
                  >
                    {'Back to log in'}
                  </a>
                </>
              ) : (
                <>
                  <span className="w-12 h-12 rounded-full bg-secondary-container text-primary flex items-center justify-center">
                    <span className="material-symbols-outlined text-[24px]">
                      {'mark_email_read'}
                    </span>
                  </span>
                  <h1 className="font-page-title text-page-title text-on-surface">
                    {busy
                      ? 'Confirming your new email…'
                      : 'Confirm your new email'}
                  </h1>
                  <p className="font-body-dense text-body-dense text-on-surface-variant">
                    {
                      'Confirm the new address for your Billing Console sign-in. Your old address is told about the change.'
                    }
                  </p>
                  {error && (
                    <p
                      role="alert"
                      className="font-caption text-caption text-error"
                    >
                      {error}
                    </p>
                  )}
                  <form onSubmit={submit} className="w-full">
                    <button
                      type="submit"
                      disabled={busy}
                      className="h-10 w-full rounded-lg bg-primary text-on-primary font-body-medium text-body-medium disabled:opacity-60"
                    >
                      {busy ? 'Confirming…' : 'Confirm new email'}
                    </button>
                  </form>
                </>
              )}
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}

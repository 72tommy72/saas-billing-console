// Layout and utility classes follow the supplied Stitch screen.
import type { FormEventHandler } from 'react';
interface Props {
  submit: FormEventHandler<HTMLFormElement>;
  busy: boolean;
  invalid: boolean;
  notice: string;
  error: string;
}
export function ConfirmEmailView(p: Props) {
  return (
    <div className="min-h-full bg-background font-body-default text-on-surface antialiased">
      <div className="flex flex-col lg:flex-row auth-shell">
        <aside className="relative hidden lg:flex lg:w-[45%] flex-col justify-between overflow-hidden bg-gradient-to-br from-[#4338CA] via-primary to-[#312E81] p-space-2xl text-on-primary auth-brand-panel">
          <div className="pointer-events-none absolute inset-0 opacity-20">
            <div className="absolute -left-20 -top-20 h-96 w-96 rounded-full bg-primary-fixed blur-3xl"></div>
            <div className="absolute bottom-10 right-0 h-80 w-80 rounded-full bg-tertiary-container blur-3xl"></div>
            <svg
              className="h-full w-full opacity-10"
              xmlns="http://www.w3.org/2000/svg"
            >
              <defs>
                <pattern
                  height="40"
                  id="auth-mesh"
                  patternUnits="userSpaceOnUse"
                  width="40"
                >
                  <path
                    d="M 40 0 L 0 0 0 40"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1"
                  ></path>
                </pattern>
              </defs>
              <rect fill="url(#auth-mesh)" height="100%" width="100%"></rect>
            </svg>
          </div>
          <div className="relative z-10 flex items-center gap-space-sm auth-brand-mark">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-surface-container-lowest/15 backdrop-blur-md">
              <span className="material-symbols-outlined text-[24px] text-on-primary">
                {'payments'}
              </span>
            </div>
            <div className="flex flex-col">
              <span className="font-display-title text-card-title text-on-primary">
                {'Billing Console'}
              </span>
              <span className="font-caption text-caption text-primary-fixed-dim uppercase tracking-wider">
                {'Enterprise Subscriptions'}
              </span>
            </div>
          </div>
          <div className="relative z-10 max-w-lg space-y-space-md">
            <div className="inline-flex items-center gap-space-xs rounded-full bg-surface-container-lowest/10 px-space-md py-space-xs backdrop-blur-md">
              <span className="material-symbols-outlined text-[16px] text-primary-fixed">
                {'verified_user'}
              </span>
              <span className="font-caption-medium text-caption-medium text-primary-fixed">
                {'Account security'}
              </span>
            </div>
            <h1 className="font-display-title text-display-title text-on-primary tracking-tight">
              {'Operational certainty for recurring revenue.'}
            </h1>
            <p className="font-body-default text-body-default text-primary-fixed-dim">
              {
                'Sign in securely to manage your recurring subscriptions, invoices and company billing.'
              }
            </p>
          </div>
        </aside>
        <div className="flex w-full flex-1 flex-col justify-center bg-background px-margin-mobile py-space-xl sm:px-gutter lg:w-[55%] lg:px-space-2xl auth-scroll">
          <div className="mx-auto flex w-full max-w-[440px] flex-col items-center">
            <div className="mb-space-lg flex items-center gap-space-sm lg:hidden">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-on-primary">
                <span className="material-symbols-outlined text-[24px]">
                  {'payments'}
                </span>
              </div>
              <span className="font-display-title text-card-title text-on-surface">
                {'Billing Console'}
              </span>
            </div>
            <main className="w-full">
              <div className="flex flex-col w-full">
                <div className="flex flex-col gap-space-xl w-full">
                  {!p.notice && !p.invalid && (
                    <section
                      aria-labelledby="state-a-title"
                      className="flex flex-col w-full"
                    >
                      <div className="flex items-center justify-between mb-space-xs px-space-xs">
                        <span className="font-mono-data text-mono-data font-semibold text-secondary uppercase tracking-wider">
                          {'Email verification'}
                        </span>
                        <span className="inline-flex items-center gap-space-xs rounded-full bg-secondary-container/60 px-space-sm py-0.5 text-on-secondary-fixed">
                          <span className="material-symbols-outlined text-[14px] text-primary animate-spin">
                            {'sync'}
                          </span>
                          <span className="font-caption-medium text-caption-medium">
                            {p.busy ? 'Verifying token' : 'Ready to verify'}
                          </span>
                        </span>
                      </div>
                      <div className="relative overflow-hidden rounded-xl bg-surface-container-lowest p-space-lg shadow-sm">
                        <div className="absolute inset-x-0 top-0 h-1 bg-surface-container overflow-hidden">
                          <div
                            className="h-full bg-primary-container transition-all duration-700 ease-out w-2/5"
                            id="progress-bar"
                          ></div>
                        </div>
                        <div className="flex flex-col items-center text-center pt-space-md pb-space-sm">
                          <div className="relative mb-space-lg flex h-20 w-20 items-center justify-center">
                            <div className="absolute inset-0 rounded-full bg-primary-fixed/30 animate-pulse"></div>
                            <svg
                              className="h-16 w-16 animate-spin text-primary-container"
                              fill="none"
                              viewBox="0 0 64 64"
                            >
                              <circle
                                className="opacity-20"
                                cx="32"
                                cy="32"
                                r="28"
                                stroke="currentColor"
                                strokeWidth="4"
                              ></circle>
                              <path
                                d="M32 4C16.536 4 4 16.536 4 32C4 36.31 4.975 40.395 6.721 44"
                                stroke="currentColor"
                                strokeLinecap="round"
                                strokeWidth="4"
                              ></path>
                            </svg>
                            <div className="absolute flex items-center justify-center">
                              <span className="material-symbols-outlined text-[26px] text-primary-container">
                                {'enhanced_encryption'}
                              </span>
                            </div>
                          </div>
                          <h2
                            className="font-page-title text-page-title text-on-surface mb-space-xs tracking-tight"
                            id="state-a-title"
                          >
                            {p.busy
                              ? 'Confirming your email…'
                              : 'Confirm your email'}
                          </h2>
                          <p className="font-body-dense text-body-dense text-secondary max-w-sm mb-space-lg">
                            {
                              'Confirm the email address for your Billing Console sign-in.'
                            }
                          </p>
                          {p.error && (
                            <p
                              className="text-error font-caption text-caption"
                              role="alert"
                            >
                              {p.error}
                            </p>
                          )}
                          <form className="mt-4" onSubmit={p.submit}>
                            <button
                              type="submit"
                              disabled={p.busy}
                              className="h-10 px-4 rounded-lg bg-primary text-on-primary font-semibold"
                            >
                              {p.busy ? 'Confirming…' : 'Confirm email'}
                            </button>
                          </form>
                        </div>
                      </div>
                    </section>
                  )}
                  {!!p.notice && (
                    <section
                      aria-labelledby="state-b-title"
                      className="flex flex-col w-full"
                    >
                      <div className="flex items-center justify-between mb-space-xs px-space-xs">
                        <span className="font-mono-data text-mono-data font-semibold text-secondary uppercase tracking-wider">
                          {'Success'}
                        </span>
                        <span className="inline-flex items-center gap-space-xs rounded-full bg-[#DCFCE7] px-space-sm py-0.5 text-[#16A34A]">
                          <span className="material-symbols-outlined text-[14px]">
                            {'check_circle'}
                          </span>
                          <span className="font-caption-medium text-caption-medium">
                            {'Verified'}
                          </span>
                        </span>
                      </div>
                      <div className="relative overflow-hidden rounded-xl bg-surface-container-lowest p-space-lg shadow-sm">
                        <div className="flex flex-col items-center text-center">
                          <div className="mb-space-md flex h-16 w-16 items-center justify-center rounded-full bg-[#DCFCE7] text-[#16A34A] shadow-sm">
                            <span
                              className="material-symbols-outlined text-[32px]"
                              style={{ fontVariationSettings: "'FILL' 1" }}
                            >
                              {'check_circle'}
                            </span>
                          </div>
                          <h2
                            className="font-page-title-mobile text-page-title-mobile text-on-surface mb-space-xs tracking-tight"
                            id="state-b-title"
                          >
                            {'Email confirmed'}
                          </h2>
                          <div className="rounded-lg bg-surface-container-low p-space-md w-full text-left mb-space-lg">
                            <div className="flex items-start gap-space-sm">
                              <span className="material-symbols-outlined text-[20px] text-primary shrink-0 mt-0.5">
                                {'admin_panel_settings'}
                              </span>
                              <p className="font-mono-data text-mono-data text-secondary">
                                {'Your sign-in email is now verified.'}
                              </p>
                            </div>
                          </div>
                          <a
                            className="flex w-full h-10 items-center justify-center gap-space-xs rounded-lg bg-primary-container px-space-md font-body-medium text-body-medium text-on-primary transition hover:bg-primary active:bg-[#3730A3] focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 shadow-sm"
                            href="#dashboard"
                            onClick={() => window.location.assign('/overview')}
                          >
                            <span>{'Continue to dashboard'}</span>
                            <span className="material-symbols-outlined text-[18px]">
                              {'arrow_forward'}
                            </span>
                          </a>
                        </div>
                      </div>
                    </section>
                  )}
                  {p.invalid && (
                    <section
                      aria-labelledby="state-c-title"
                      className="flex flex-col w-full"
                    >
                      <div className="flex items-center justify-between mb-space-xs px-space-xs">
                        <span className="font-mono-data text-mono-data font-semibold text-secondary uppercase tracking-wider">
                          {'Verification link'}
                        </span>
                        <span className="inline-flex items-center gap-space-xs rounded-full bg-[#FEF3C7] px-space-sm py-0.5 text-[#D97706]">
                          <span className="material-symbols-outlined text-[14px]">
                            {'alarm_off'}
                          </span>
                          <span className="font-caption-medium text-caption-medium">
                            {'Link unavailable'}
                          </span>
                        </span>
                      </div>
                      <div className="relative overflow-hidden rounded-xl bg-surface-container-lowest p-space-lg shadow-sm">
                        <div className="flex flex-col items-center text-center">
                          <div className="mb-space-md flex h-16 w-16 items-center justify-center rounded-full bg-[#FEF3C7] text-[#D97706] shadow-sm">
                            <span className="material-symbols-outlined text-[32px]">
                              {'schedule'}
                            </span>
                          </div>
                          <h2
                            className="font-section-title text-section-title text-[#92400E] mb-space-xs tracking-tight"
                            id="state-c-title"
                          >
                            {'This link is invalid or has expired'}
                          </h2>
                          <p className="font-body-dense text-body-dense text-secondary max-w-sm mb-space-lg">
                            {'Sign in to request another verification link.'}
                          </p>
                          <div className="flex flex-col sm:flex-row gap-space-sm w-full">
                            <button
                              className="flex flex-1 h-10 items-center justify-center gap-space-xs rounded-lg bg-surface-container-lowest px-space-md font-body-medium text-body-medium text-on-surface hover:bg-surface-container-low transition focus:outline-none focus:ring-2 focus:ring-primary shadow-sm"
                              type="button"
                              onClick={() => window.location.assign('/login')}
                            >
                              <span className="material-symbols-outlined text-[18px] text-secondary">
                                {'login'}
                              </span>
                              <span>{'Log in'}</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    </section>
                  )}
                </div>
              </div>
            </main>
          </div>
        </div>
      </div>
    </div>
  );
}

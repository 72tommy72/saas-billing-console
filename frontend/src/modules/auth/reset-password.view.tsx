// Layout and utility classes follow the supplied Stitch screen.
import type { FormEventHandler } from 'react';
interface Props {
  submit: FormEventHandler<HTMLFormElement>;
  error: string;
  notice: string;
  busy: boolean;
  invalid: boolean;
  showPassword: boolean;
  togglePassword: () => void;
  password: string;
  setPassword: (value: string) => void;
}
export function ResetPasswordView(p: Props) {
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
                <div className="flex flex-col gap-space-2xl w-full">
                  {!p.notice && !p.invalid && (
                    <section
                      className="flex flex-col w-full"
                      id="state-a-container"
                    >
                      <div className="flex items-center justify-between pb-space-sm mb-space-md">
                        <div className="flex items-center gap-space-xs">
                          <span className="inline-flex items-center px-space-sm py-space-xs rounded-full bg-surface-container-high text-primary font-caption-medium text-caption-medium tracking-wide uppercase">
                            {'Active Flow'}
                          </span>
                          <span className="font-caption text-caption text-secondary">
                            {'Step 2 of 2'}
                          </span>
                        </div>
                      </div>
                      <div className="w-full bg-surface-container-lowest rounded-xl shadow-sm p-space-lg sm:p-space-xl flex flex-col gap-space-lg relative overflow-hidden">
                        <div className="absolute -right-12 -top-12 h-36 w-36 rounded-full bg-surface-container-low pointer-events-none"></div>
                        <div className="flex flex-col gap-space-sm">
                          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-surface-container text-primary shadow-xs">
                            <span className="material-symbols-outlined text-[24px]">
                              {'key_vertical'}
                            </span>
                          </div>
                          <div className="flex flex-col mt-space-xs">
                            <h2 className="font-page-title text-page-title text-on-surface tracking-tight">
                              {'Choose a new password'}
                            </h2>
                            <p className="font-body-dense text-body-dense text-secondary mt-space-xs">
                              {
                                "Create a strong password to protect your company's billing data."
                              }
                            </p>
                          </div>
                        </div>
                        <form
                          className="flex flex-col gap-space-md"
                          onSubmit={p.submit}
                        >
                          {p.error && (
                            <p
                              className="text-error font-caption text-caption"
                              role="alert"
                            >
                              {p.error}
                            </p>
                          )}
                          <div className="flex flex-col">
                            <label
                              className="font-label-default text-label-default text-on-surface mb-space-xs flex items-center justify-between"
                              htmlFor="new-password"
                            >
                              <span>{'New password'}</span>
                              <span
                                className="font-caption text-caption text-secondary"
                                id="strength-label"
                              >
                                {p.password.length >= 8 &&
                                /[A-Za-z]/.test(p.password) &&
                                /\d/.test(p.password)
                                  ? 'Password requirements met'
                                  : 'Password requirements'}
                              </span>
                            </label>
                            <div className="relative flex items-center">
                              <input
                                className="w-full h-10 px-space-md pr-10 rounded-lg bg-surface-container-lowest text-on-surface font-body-dense shadow-sm outline-none transition-all placeholder:text-outline"
                                id="new-password"
                                placeholder="Enter new password"
                                name="password"
                                type={p.showPassword ? 'text' : 'password'}
                                autoComplete="new-password"
                                aria-label="New password"
                                onChange={(e) =>
                                  p.setPassword(e.currentTarget.value)
                                }
                              />
                              <button
                                className="absolute right-3 text-secondary hover:text-on-surface focus:outline-none flex items-center justify-center"
                                id="toggle-password"
                                type="button"
                                onClick={p.togglePassword}
                                aria-label="Toggle password visibility"
                              >
                                <span
                                  className="material-symbols-outlined text-[18px]"
                                  id="toggle-icon"
                                >
                                  {'visibility'}
                                </span>
                              </button>
                            </div>
                            <ul className="flex flex-col gap-space-xs mt-space-sm pl-space-xs">
                              <li
                                className="flex items-center gap-space-xs font-caption text-caption text-on-surface"
                                id="req-length"
                              >
                                <span className="material-symbols-outlined text-[16px] text-primary">
                                  {p.password.length >= 8
                                    ? 'check_circle'
                                    : 'radio_button_unchecked'}
                                </span>
                                <span>{'At least 8 characters'}</span>
                              </li>
                              <li
                                className="flex items-center gap-space-xs font-caption text-caption text-on-surface"
                                id="req-letter"
                              >
                                <span className="material-symbols-outlined text-[16px] text-primary">
                                  {/[A-Za-z]/.test(p.password)
                                    ? 'check_circle'
                                    : 'radio_button_unchecked'}
                                </span>
                                <span>{'Contains a letter'}</span>
                              </li>
                              <li
                                className="flex items-center gap-space-xs font-caption text-caption text-on-surface"
                                id="req-number"
                              >
                                <span className="material-symbols-outlined text-[16px] text-primary">
                                  {/\d/.test(p.password)
                                    ? 'check_circle'
                                    : 'radio_button_unchecked'}
                                </span>
                                <span>{'Contains a number'}</span>
                              </li>
                            </ul>
                          </div>
                          <div className="flex flex-col">
                            <label
                              className="font-label-default text-label-default text-on-surface mb-space-xs"
                              htmlFor="confirm-password"
                            >
                              {' Confirm new password '}
                            </label>
                            <div className="relative flex items-center">
                              <input
                                className="w-full h-10 px-space-md rounded-lg bg-surface-container-lowest text-on-surface font-body-dense shadow-sm outline-none transition-all placeholder:text-outline"
                                id="confirm-password"
                                placeholder="Re-enter password"
                                name="confirmPassword"
                                type={p.showPassword ? 'text' : 'password'}
                                autoComplete="new-password"
                                required
                              />
                            </div>
                          </div>
                          <div className="flex items-start gap-space-sm p-space-md rounded-lg bg-secondary-container/40 text-on-secondary-fixed">
                            <span className="material-symbols-outlined text-[18px] text-tertiary mt-0.5">
                              {'lock_reset'}
                            </span>
                            <div className="flex flex-col">
                              <p className="font-caption-medium text-caption-medium text-tertiary">
                                {'Session Invalidation'}
                              </p>
                              <p className="font-caption text-caption text-on-secondary-fixed">
                                {
                                  "You'll be safely signed out on all other active devices & token sessions."
                                }
                              </p>
                            </div>
                          </div>
                          <button
                            className="w-full h-10 mt-space-xs flex items-center justify-center gap-space-xs rounded-lg bg-primary-container text-on-primary font-body-medium shadow-sm hover:bg-primary transition-colors focus:outline-none"
                            type="submit"
                            disabled={p.busy}
                          >
                            <span>
                              {p.busy ? 'Updating…' : 'Reset password'}
                            </span>
                            <span className="material-symbols-outlined text-[18px]">
                              {'arrow_forward'}
                            </span>
                          </button>
                        </form>
                        <div className="flex items-center justify-center pt-space-xs">
                          <a
                            className="font-caption-medium text-caption-medium text-secondary hover:text-on-surface flex items-center gap-1"
                            href="/login"
                          >
                            <span className="material-symbols-outlined text-[14px]">
                              {'arrow_back'}
                            </span>
                            {' Back to organization sign-in '}
                          </a>
                        </div>
                      </div>
                    </section>
                  )}
                  {!!p.notice && (
                    <section
                      className="flex flex-col w-full"
                      id="state-b-container"
                    >
                      <div className="flex items-center justify-between pb-space-sm mb-space-md">
                        <span className="inline-flex items-center px-space-sm py-space-xs rounded-full bg-surface-container-high text-on-surface font-caption-medium text-caption-medium uppercase tracking-wide">
                          {'Success'}
                        </span>
                        <span className="font-mono-data text-mono-data text-secondary">
                          {'Session Cleared'}
                        </span>
                      </div>
                      <div className="w-full bg-surface-container-lowest rounded-xl shadow-sm p-space-lg sm:p-space-xl flex flex-col items-center text-center relative overflow-hidden">
                        <div className="flex h-14 w-14 items-center justify-center rounded-full bg-surface-container-low mb-space-md">
                          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary text-on-primary shadow-xs">
                            <span className="material-symbols-outlined text-[22px]">
                              {'check'}
                            </span>
                          </div>
                        </div>
                        <h3 className="font-section-title text-section-title text-on-surface tracking-tight">
                          {'Password updated'}
                        </h3>
                        <p className="font-body-dense text-body-dense text-secondary mt-space-xs max-w-xs">
                          {
                            ' Your credentials have been securely re-keyed. Please sign in with your new password to resume billing administration. '
                          }
                        </p>
                        <div className="w-full mt-space-lg flex flex-col gap-space-sm">
                          <button
                            className="w-full h-10 flex items-center justify-center rounded-lg bg-primary-container text-on-primary font-body-medium shadow-sm hover:bg-primary transition-colors focus:outline-none"
                            type="button"
                            onClick={() => window.location.assign('/login')}
                          >
                            {' Log in '}
                          </button>
                        </div>
                      </div>
                    </section>
                  )}
                  {p.invalid && (
                    <section
                      className="flex flex-col w-full"
                      id="state-c-container"
                    >
                      <div className="flex items-center justify-between pb-space-sm mb-space-md">
                        <span className="inline-flex items-center px-space-sm py-space-xs rounded-full bg-error-container text-on-error-container font-caption-medium text-caption-medium uppercase tracking-wide">
                          {'Invalid link'}
                        </span>
                        <span className="font-mono-data text-mono-data text-error">
                          {'Request another link'}
                        </span>
                      </div>
                      <div className="w-full bg-surface-container-lowest rounded-xl shadow-sm p-space-lg sm:p-space-xl flex flex-col items-center text-center relative overflow-hidden">
                        <div className="flex h-14 w-14 items-center justify-center rounded-full bg-surface-container-low mb-space-md">
                          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-surface-container-highest text-secondary shadow-xs">
                            <span className="material-symbols-outlined text-[22px]">
                              {'timer_off'}
                            </span>
                          </div>
                        </div>
                        <h3 className="font-section-title text-section-title text-on-surface tracking-tight">
                          {'This link is invalid or has expired'}
                        </h3>
                        <p className="font-body-dense text-body-dense text-secondary mt-space-xs max-w-sm">
                          {'Request a fresh password reset link and try again.'}
                        </p>
                        <div className="w-full mt-space-lg flex flex-col gap-space-sm">
                          <button
                            className="w-full h-10 flex items-center justify-center gap-space-xs rounded-lg bg-primary-container text-on-primary font-body-medium shadow-sm hover:bg-primary transition-colors focus:outline-none"
                            type="button"
                            onClick={() =>
                              window.location.assign('/forgot-password')
                            }
                          >
                            <span>{'Request a new link'}</span>
                            <span className="material-symbols-outlined text-[16px]">
                              {'outgoing_mail'}
                            </span>
                          </button>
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

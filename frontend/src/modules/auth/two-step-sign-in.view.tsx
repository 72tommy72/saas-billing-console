// Layout and utility classes follow the supplied Stitch screen.
import type { FormEventHandler } from 'react';
interface Props {
  submit: FormEventHandler<HTMLFormElement>;
  error: string;
  busy: boolean;
  recovery: boolean;
  toggleRecovery: () => void;
  limited: boolean;
  digits: string[];
  setDigit: (index: number, value: string) => void;
  paste: (value: string) => void;
  previous: (index: number) => void;
}
export function TwoStepSignInView(p: Props) {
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
                  {!p.recovery && !p.limited && (
                    <section className="w-full flex flex-col items-center">
                      <div className="w-full rounded-xl bg-surface-container-lowest p-space-lg sm:p-space-xl shadow-sm">
                        <div className="flex justify-center mb-space-md">
                          <div className="relative flex h-14 w-14 items-center justify-center rounded-full bg-surface-container text-primary">
                            <span
                              className="material-symbols-outlined text-[28px]"
                              style={{ fontVariationSettings: "'FILL' 1" }}
                            >
                              {'security'}
                            </span>
                            <div className="absolute inset-0 rounded-full bg-primary-container opacity-10 animate-ping"></div>
                          </div>
                        </div>
                        <div className="text-center mb-space-lg">
                          <h2 className="font-page-title text-page-title text-on-surface tracking-tight">
                            {'Enter your verification code'}
                          </h2>
                          <p className="font-body-dense text-body-dense text-secondary mt-space-xs">
                            {
                              ' Open your authenticator app and enter the 6-digit code for Billing Console. '
                            }
                          </p>
                        </div>
                        <form className="space-y-space-md" onSubmit={p.submit}>
                          <div>
                            <div
                              className="flex items-center justify-between gap-space-xs sm:gap-space-sm mb-space-sm"
                              id="otp-container"
                            >
                              <input
                                autoFocus
                                className="otp-input w-11 h-12 sm:w-12 sm:h-13 text-center font-mono-data text-display-title text-on-surface bg-surface-container-low rounded-lg focus:bg-surface-container-lowest focus:text-primary outline-none transition-all shadow-sm"
                                maxLength={1}
                                pattern="[0-9]*"
                                type="text"
                                id="otp-0"
                                value={p.digits[0]}
                                onChange={(e) =>
                                  p.setDigit(0, e.currentTarget.value)
                                }
                                onPaste={(e) => {
                                  e.preventDefault();
                                  p.paste(e.clipboardData.getData('text'));
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Backspace' && !p.digits[0])
                                    p.previous(0);
                                }}
                                aria-label="Code digit 1"
                                autoComplete="one-time-code"
                                inputMode="numeric"
                              />
                              <input
                                className="otp-input w-11 h-12 sm:w-12 sm:h-13 text-center font-mono-data text-display-title text-on-surface bg-surface-container-low rounded-lg focus:bg-surface-container-lowest focus:text-primary outline-none transition-all shadow-sm"
                                maxLength={1}
                                pattern="[0-9]*"
                                type="text"
                                id="otp-1"
                                value={p.digits[1]}
                                onChange={(e) =>
                                  p.setDigit(1, e.currentTarget.value)
                                }
                                onPaste={(e) => {
                                  e.preventDefault();
                                  p.paste(e.clipboardData.getData('text'));
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Backspace' && !p.digits[1])
                                    p.previous(1);
                                }}
                                aria-label="Code digit 2"
                                autoComplete="one-time-code"
                                inputMode="numeric"
                              />
                              <input
                                className="otp-input w-11 h-12 sm:w-12 sm:h-13 text-center font-mono-data text-display-title text-on-surface bg-surface-container-low rounded-lg focus:bg-surface-container-lowest focus:text-primary outline-none transition-all shadow-sm"
                                maxLength={1}
                                pattern="[0-9]*"
                                type="text"
                                id="otp-2"
                                value={p.digits[2]}
                                onChange={(e) =>
                                  p.setDigit(2, e.currentTarget.value)
                                }
                                onPaste={(e) => {
                                  e.preventDefault();
                                  p.paste(e.clipboardData.getData('text'));
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Backspace' && !p.digits[2])
                                    p.previous(2);
                                }}
                                aria-label="Code digit 3"
                                autoComplete="one-time-code"
                                inputMode="numeric"
                              />
                              <input
                                className="otp-input w-11 h-12 sm:w-12 sm:h-13 text-center font-mono-data text-display-title text-on-surface bg-surface-container-low rounded-lg focus:bg-surface-container-lowest focus:text-primary outline-none transition-all shadow-sm"
                                maxLength={1}
                                pattern="[0-9]*"
                                type="text"
                                id="otp-3"
                                value={p.digits[3]}
                                onChange={(e) =>
                                  p.setDigit(3, e.currentTarget.value)
                                }
                                onPaste={(e) => {
                                  e.preventDefault();
                                  p.paste(e.clipboardData.getData('text'));
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Backspace' && !p.digits[3])
                                    p.previous(3);
                                }}
                                aria-label="Code digit 4"
                                autoComplete="one-time-code"
                                inputMode="numeric"
                              />
                              <input
                                className="otp-input w-11 h-12 sm:w-12 sm:h-13 text-center font-mono-data text-display-title text-on-surface bg-surface-container-low rounded-lg focus:bg-surface-container-lowest focus:text-primary outline-none transition-all shadow-sm"
                                maxLength={1}
                                pattern="[0-9]*"
                                type="text"
                                id="otp-4"
                                value={p.digits[4]}
                                onChange={(e) =>
                                  p.setDigit(4, e.currentTarget.value)
                                }
                                onPaste={(e) => {
                                  e.preventDefault();
                                  p.paste(e.clipboardData.getData('text'));
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Backspace' && !p.digits[4])
                                    p.previous(4);
                                }}
                                aria-label="Code digit 5"
                                autoComplete="one-time-code"
                                inputMode="numeric"
                              />
                              <input
                                className="otp-input w-11 h-12 sm:w-12 sm:h-13 text-center font-mono-data text-display-title text-on-surface bg-surface-container-low rounded-lg focus:bg-surface-container-lowest focus:text-primary outline-none transition-all shadow-sm"
                                maxLength={1}
                                pattern="[0-9]*"
                                type="text"
                                id="otp-5"
                                value={p.digits[5]}
                                onChange={(e) =>
                                  p.setDigit(5, e.currentTarget.value)
                                }
                                onPaste={(e) => {
                                  e.preventDefault();
                                  p.paste(e.clipboardData.getData('text'));
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Backspace' && !p.digits[5])
                                    p.previous(5);
                                }}
                                aria-label="Code digit 6"
                                autoComplete="one-time-code"
                                inputMode="numeric"
                              />
                            </div>
                            {!!p.error && (
                              <div className="flex items-center gap-space-xs rounded-lg bg-error-container/60 px-space-sm py-space-xs text-error mt-space-sm">
                                <span className="material-symbols-outlined text-[16px] flex-shrink-0">
                                  {'error'}
                                </span>
                                <span className="font-caption-medium text-caption-medium">
                                  {p.error}
                                </span>
                              </div>
                            )}
                          </div>
                          <button
                            className="w-full h-10 rounded-lg bg-primary-container text-on-primary font-body-medium text-body-medium shadow-sm hover:bg-primary transition-colors flex items-center justify-center gap-space-xs"
                            type="submit"
                            disabled={p.busy || p.digits.some((d) => !d)}
                          >
                            <span>{p.busy ? 'Verifying…' : 'Verify'}</span>
                            <span className="material-symbols-outlined text-[18px]">
                              {'arrow_forward'}
                            </span>
                          </button>
                        </form>
                        <div className="mt-space-lg flex flex-col items-center gap-space-sm">
                          <a
                            className="font-body-medium text-body-medium text-primary hover:text-on-primary-fixed-variant font-medium transition-colors"
                            href="#state-b"
                            role="button"
                            tabIndex={0}
                            onClick={p.toggleRecovery}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                p.toggleRecovery();
                              }
                            }}
                          >
                            {' Use a recovery code instead '}
                          </a>
                          <a
                            className="inline-flex items-center gap-space-xs font-caption text-caption text-secondary hover:text-on-surface transition-colors"
                            href="/login"
                          >
                            <span className="material-symbols-outlined text-[14px]">
                              {'arrow_back'}
                            </span>
                            <span>{'Back to log in'}</span>
                          </a>
                        </div>
                      </div>
                    </section>
                  )}
                  {p.recovery && !p.limited && (
                    <section
                      className="w-full flex flex-col items-center"
                      id="state-b"
                    >
                      <div className="w-full rounded-xl bg-surface-container-lowest p-space-lg shadow-sm relative overflow-hidden">
                        <div className="flex items-center justify-between mb-space-md">
                          <span className="inline-flex items-center gap-space-xs rounded-full bg-secondary-container px-space-sm py-0.5 text-on-secondary-container font-caption-medium text-caption-medium">
                            <span className="material-symbols-outlined text-[14px]">
                              {'key_off'}
                            </span>
                            <span>{'Recovery code'}</span>
                          </span>
                        </div>
                        <div className="mb-space-md">
                          <h3 className="font-section-title text-section-title text-on-surface">
                            {'Enter backup recovery code'}
                          </h3>
                          <p className="font-body-dense text-body-dense text-secondary mt-space-xs">
                            {
                              ' If you lost your mobile device, enter one of your 10-character backup recovery codes. '
                            }
                          </p>
                        </div>
                        <form className="space-y-space-md" onSubmit={p.submit}>
                          {p.error && (
                            <p
                              className="text-error font-caption text-caption"
                              role="alert"
                            >
                              {p.error}
                            </p>
                          )}
                          <div>
                            <label
                              className="block font-label-default text-label-default text-on-surface mb-1"
                              htmlFor="recovery-code-input"
                            >
                              {' Recovery code '}
                            </label>
                            <div className="relative">
                              <input
                                className="w-full h-10 rounded-lg bg-surface-container-low px-space-md font-mono-data text-body-medium text-on-surface placeholder:text-outline outline-none focus:bg-surface-container-lowest focus:ring-2 focus:ring-primary-container shadow-sm transition-all"
                                id="recovery-code-input"
                                placeholder="xxxxx-xxxxx"
                                type="text"
                                name="code"
                                autoComplete="one-time-code"
                                required
                                minLength={6}
                                maxLength={20}
                              />
                              <div className="absolute right-3 top-2.5 text-outline">
                                <span className="material-symbols-outlined text-[18px]">
                                  {'pin'}
                                </span>
                              </div>
                            </div>
                            <p className="font-caption text-caption text-secondary mt-1 flex items-center gap-1">
                              <span className="material-symbols-outlined text-[14px]">
                                {'info'}
                              </span>
                              {' Each recovery code works once. '}
                            </p>
                          </div>
                          <button
                            className="w-full h-10 rounded-lg bg-primary-container text-on-primary font-body-medium text-body-medium shadow-sm hover:bg-primary transition-colors"
                            type="submit"
                            disabled={p.busy}
                          >
                            {p.busy ? 'Verifying…' : 'Verify'}
                          </button>
                        </form>
                        <div className="mt-space-md text-center">
                          <button
                            className="font-body-medium text-body-medium text-primary hover:text-on-primary-fixed-variant transition-colors"
                            type="button"
                            onClick={p.toggleRecovery}
                          >
                            {' Use authenticator app code instead '}
                          </button>
                        </div>
                      </div>
                    </section>
                  )}
                  {p.limited && (
                    <section className="w-full flex flex-col items-center">
                      <div className="w-full rounded-xl bg-surface-container-lowest p-space-lg shadow-sm">
                        <div className="flex items-center justify-between mb-space-md">
                          <span className="inline-flex items-center gap-space-xs rounded-full bg-error-container px-space-sm py-0.5 text-on-error-container font-caption-medium text-caption-medium">
                            <span className="material-symbols-outlined text-[14px]">
                              {'timer_off'}
                            </span>
                            <span>{'Rate limited'}</span>
                          </span>
                          <span className="font-mono-data text-caption text-outline">
                            {'HTTP 429'}
                          </span>
                        </div>
                        <div className="rounded-xl bg-error-container/40 p-space-md text-on-surface">
                          <div className="flex items-start gap-space-sm">
                            <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg bg-error text-on-error">
                              <span className="material-symbols-outlined text-[20px]">
                                {'lock_clock'}
                              </span>
                            </div>
                            <div className="space-y-1">
                              <h4 className="font-body-medium text-body-medium font-semibold text-error">
                                {'Too many attempts. Try again later.'}
                              </h4>
                              <p className="font-caption text-caption text-on-surface-variant leading-relaxed">
                                {p.error}
                              </p>
                            </div>
                          </div>
                        </div>
                        <div className="mt-space-md space-y-space-sm">
                          <a
                            className="block text-center font-caption text-caption text-secondary hover:text-on-surface transition-colors py-1"
                            href="/login"
                          >
                            {' Back to log in '}
                          </a>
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

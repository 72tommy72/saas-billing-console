// Layout and utility classes follow the supplied Stitch screen.
import type { FormEventHandler } from 'react';
interface Props {
  submit: FormEventHandler<HTMLFormElement>;
  error: string;
  notice: string;
  demo: boolean;
  busy: boolean;
  again: () => void;
}
export function ForgotPasswordView(p: Props) {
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
                {!p.notice && (
                  <section
                    className="flex flex-col rounded-xl bg-surface-container-lowest p-space-lg shadow-sm transition-all duration-300"
                    id="cardStateA"
                  >
                    <div className="flex flex-col items-start gap-space-md">
                      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-secondary-container text-primary">
                        <span className="material-symbols-outlined text-[24px]">
                          {'lock_reset'}
                        </span>
                      </div>
                      <div className="flex flex-col gap-space-xs">
                        <h2 className="font-page-title text-page-title text-on-surface tracking-tight">
                          {'Reset your password'}
                        </h2>
                        <p className="font-body-dense text-body-dense text-secondary">
                          {
                            " Enter your work email and we'll send you a link to choose a new password. "
                          }
                        </p>
                      </div>
                      <form
                        className="mt-space-xs flex w-full flex-col gap-space-md"
                        id="recoveryForm"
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
                        <div className="flex flex-col gap-1.5">
                          <label
                            className="font-label-default text-label-default text-on-surface"
                            htmlFor="workEmail"
                          >
                            {' Work email '}
                          </label>
                          <div className="relative flex items-center">
                            <span className="pointer-events-none absolute left-3 flex items-center text-outline">
                              <span className="material-symbols-outlined text-[18px]">
                                {'mail'}
                              </span>
                            </span>
                            <input
                              className="h-10 w-full rounded-lg bg-surface-container-lowest pl-9 pr-3 font-body-dense text-body-dense text-on-surface shadow-sm outline-none transition-colors placeholder:text-outline focus:shadow-md"
                              id="workEmail"
                              placeholder="sara@acme.com"
                              required
                              type="email"
                              name="email"
                              autoComplete="email"
                            />
                          </div>
                        </div>
                        <button
                          className="flex h-10 w-full items-center justify-center gap-space-xs rounded-lg bg-primary-container px-space-md font-body-medium text-body-medium text-on-primary shadow-sm transition-colors hover:bg-primary active:bg-on-primary-fixed-variant"
                          id="submitBtn"
                          type="submit"
                          disabled={p.busy}
                        >
                          <span>{p.busy ? 'Sending…' : 'Send reset link'}</span>
                          <span className="material-symbols-outlined text-[18px]">
                            {'arrow_forward'}
                          </span>
                        </button>
                      </form>
                      <div className="mt-space-sm flex w-full justify-center">
                        <a
                          className="inline-flex items-center gap-1 font-body-medium text-body-medium text-primary hover:text-on-primary-fixed-variant transition-colors"
                          href="/login"
                        >
                          <span className="material-symbols-outlined text-[16px]">
                            {'arrow_back'}
                          </span>
                          <span>{'Back to log in'}</span>
                        </a>
                      </div>
                    </div>
                  </section>
                )}
                {!!p.notice && (
                  <section
                    className="relative flex flex-col rounded-xl bg-surface-container-lowest p-space-lg shadow-sm transition-all duration-300"
                    id="cardStateB"
                  >
                    <div className="absolute right-space-lg top-space-lg">
                      <span className="inline-flex items-center gap-1 rounded-full bg-secondary-container/60 px-2.5 py-0.5 font-caption-medium text-caption-medium text-tertiary">
                        <span
                          className="material-symbols-outlined text-[14px]"
                          style={{ fontVariationSettings: "'FILL' 1" }}
                        >
                          {'check_circle'}
                        </span>
                        <span>{'Email dispatched'}</span>
                      </span>
                    </div>
                    <div className="flex flex-col items-start gap-space-md pt-space-xs">
                      <div className="relative flex h-16 w-16 items-center justify-center rounded-full bg-surface-container-high">
                        <div className="absolute inset-0 rounded-full bg-primary/10 animate-ping opacity-25"></div>
                        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-surface-container-lowest text-primary shadow-sm">
                          <span
                            className="material-symbols-outlined text-[28px]"
                            style={{ fontVariationSettings: "'FILL' 1" }}
                          >
                            {'mark_email_read'}
                          </span>
                        </div>
                      </div>
                      <div className="flex flex-col gap-space-xs pr-12">
                        <h3 className="font-section-title text-section-title text-on-surface">
                          {'Check your email'}
                        </h3>
                        <p className="font-body-dense text-body-dense text-secondary">
                          {p.demo
                            ? `${p.notice} In this local simulator, outgoing links appear in the API console log.`
                            : p.notice}
                        </p>
                      </div>
                      <div className="flex w-full flex-col gap-space-sm pt-space-xs">
                        <a
                          className="flex h-10 w-full items-center justify-center rounded-lg bg-surface-container-lowest px-space-md font-body-medium text-body-medium text-on-surface shadow-sm transition-colors hover:bg-surface-container-low"
                          href="/login"
                        >
                          {' Back to log in '}
                        </a>
                        <p className="text-center font-caption text-caption text-outline">
                          {" Didn't get it? Check spam, or "}
                          <button
                            className="font-caption-medium text-caption-medium text-primary hover:underline"
                            type="button"
                            onClick={p.again}
                          >
                            {'request another link'}
                          </button>
                          {'. '}
                        </p>
                      </div>
                    </div>
                  </section>
                )}
              </div>
            </main>
          </div>
        </div>
      </div>
    </div>
  );
}

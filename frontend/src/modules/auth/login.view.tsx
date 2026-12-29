// Layout and utility classes follow the supplied Stitch screen.
import type { FormEventHandler } from 'react';
interface Props {
  error: string;
  clearError: () => void;
  submit: FormEventHandler<HTMLFormElement>;
  showPassword: boolean;
  togglePassword: () => void;
  busy: boolean;
  demo: boolean;
  demoLogin: () => void;
  demoBusy: boolean;
}
export function LoginView(p: Props) {
  return (
    <div className="bg-background font-body-default text-body-default text-on-surface antialiased">
      <main className="w-full min-h-screen bg-background flex flex-col">
        <div className="flex flex-col w-full">
          <div className="w-full min-h-[100dvh] flex flex-col lg:flex-row auth-shell">
            <div className="relative w-full lg:w-[45%] bg-gradient-to-br from-primary-container via-primary to-inverse-surface text-on-primary p-8 lg:p-12 flex flex-col justify-between overflow-hidden auth-brand-panel">
              <div className="absolute -right-24 -top-24 w-96 h-96 rounded-full bg-primary-fixed/10 blur-3xl pointer-events-none"></div>
              <div className="absolute -left-20 bottom-12 w-80 h-80 rounded-full bg-tertiary-container/20 blur-2xl pointer-events-none"></div>
              <div className="relative z-10 flex items-center gap-3 auth-brand-mark">
                <div className="w-11 h-11 rounded-xl bg-surface-container-lowest/15 backdrop-blur-md flex items-center justify-center shadow-inner">
                  <span
                    className="material-symbols-outlined text-on-primary text-2xl"
                    style={{ fontVariationSettings: "'FILL' 1" }}
                  >
                    {'credit_card'}
                  </span>
                </div>
                <div>
                  <span className="font-display-title text-card-title tracking-tight block">
                    {'Billing Console'}
                  </span>
                  <span className="font-caption text-caption text-on-primary-container uppercase tracking-wider block">
                    {'Enterprise Suite'}
                  </span>
                </div>
              </div>
              <div className="relative z-10 my-12 lg:my-0 max-w-xl">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-surface-container-lowest/10 backdrop-blur-sm mb-6">
                  <span className="w-2 h-2 rounded-full bg-surface-container-lowest animate-pulse"></span>
                  <span className="font-caption-medium text-caption text-on-primary">
                    {'Subscription billing console'}
                  </span>
                </div>
                <h1 className="font-page-title text-page-title lg:text-display-title text-on-primary leading-tight mb-4">
                  {
                    ' Manage your subscriptions and billing with total confidence. '
                  }
                </h1>
                <p className="font-body-default text-body-default text-on-primary-container leading-relaxed mb-8">
                  {
                    'One place for your workspace subscription, Stripe invoices and billing settings.'
                  }
                </p>
                <div className="bg-surface-container-lowest/10 backdrop-blur-md rounded-xl p-5 shadow-sm space-y-4">
                  <div className="flex items-center justify-between pb-3">
                    <div className="flex items-center gap-2.5">
                      <span className="material-symbols-outlined text-primary-fixed text-lg">
                        {'sync_saved_locally'}
                      </span>
                      <span className="font-body-medium text-body-dense text-on-primary">
                        {'Example workspace'}
                      </span>
                    </div>
                    <span className="font-caption-medium text-caption text-primary-fixed bg-surface-container-lowest/15 px-2.5 py-0.5 rounded-full">
                      {'Illustrative'}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    <div className="bg-surface-container-lowest/5 rounded-lg p-3">
                      <span className="font-caption text-caption text-on-primary-container block mb-1">
                        {'Starter'}
                      </span>
                      <span className="font-mono-data text-body-medium text-on-primary">
                        {'3 seats'}
                      </span>
                    </div>
                    <div className="bg-surface-container-lowest/5 rounded-lg p-3">
                      <span className="font-caption text-caption text-on-primary-container block mb-1">
                        {'Pro seats'}
                      </span>
                      <span className="font-mono-data text-body-medium text-on-primary">
                        {'10'}
                      </span>
                    </div>
                    <div className="bg-surface-container-lowest/5 rounded-lg p-3">
                      <span className="font-caption text-caption text-on-primary-container block mb-1">
                        {'Billing'}
                      </span>
                      <span className="font-mono-data text-body-medium text-on-primary">
                        {'Monthly'}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4 mt-6">
                  <div className="flex items-start gap-3">
                    <span className="material-symbols-outlined text-primary-fixed text-xl mt-0.5">
                      {'verified_user'}
                    </span>
                    <div>
                      <span className="font-body-medium text-body-dense text-on-primary block">
                        {'Stripe Reconciliation'}
                      </span>
                      <span className="font-caption text-caption text-on-primary-container">
                        {'Keep subscription state in sync'}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <span className="material-symbols-outlined text-primary-fixed text-xl mt-0.5">
                      {'monitoring'}
                    </span>
                    <div>
                      <span className="font-body-medium text-body-dense text-on-primary block">
                        {'Tenant Billing'}
                      </span>
                      <span className="font-caption text-caption text-on-primary-container">
                        {'Manage your company subscription'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
              <div className="relative z-10 flex items-center gap-3 pt-6 text-on-primary-container font-caption text-caption">
                <span className="material-symbols-outlined text-primary-fixed text-base">
                  {'lock'}
                </span>
                <span>{'Customer billing via Stripe'}</span>
              </div>
            </div>
            <div className="w-full lg:w-[55%] bg-surface flex items-center justify-center p-6 md:p-12 lg:p-16 auth-scroll">
              <div className="w-full max-w-md mx-auto">
                {!!p.error && (
                  <div
                    className="bg-error-container/40 rounded-xl p-4 mb-6 flex items-start gap-3 shadow-sm transition-all"
                    role="alert"
                  >
                    <span
                      className="material-symbols-outlined text-error text-xl shrink-0 mt-0.5"
                      style={{ fontVariationSettings: "'FILL' 1" }}
                    >
                      {'error'}
                    </span>
                    <div className="flex-1">
                      <span className="font-body-medium text-body-dense text-error block">
                        {p.error}
                      </span>
                      <span className="font-caption text-caption text-on-surface-variant block mt-0.5">
                        {'Check your details and try again.'}
                      </span>
                    </div>
                    <button
                      className="text-on-surface-variant hover:text-on-surface shrink-0 p-1"
                      type="button"
                      onClick={p.clearError}
                    >
                      <span className="material-symbols-outlined text-base">
                        {'close'}
                      </span>
                    </button>
                  </div>
                )}
                <div className="bg-surface-container-lowest rounded-xl shadow-sm p-6 sm:p-8">
                  <div className="mb-6">
                    <h2 className="font-page-title text-page-title text-on-surface tracking-tight mb-2">
                      {'Welcome back'}
                    </h2>
                    <p className="font-body-dense text-body-dense text-on-surface-variant">
                      {'Enter your credentials to access your billing console.'}
                    </p>
                  </div>
                  <div className="mb-6 rounded-xl border border-outline-variant/60 bg-surface-container-low p-4">
                    <p className="font-label-default text-label-default text-on-surface mb-2">
                      {'Demo access'}
                    </p>
                    <button
                      className="w-full h-10 rounded-lg bg-primary text-on-primary font-label-default text-label-default flex items-center justify-center gap-2 hover:opacity-95 disabled:opacity-60 transition-opacity"
                      disabled={p.demoBusy}
                      onClick={p.demoLogin}
                      type="button"
                    >
                      <span className="material-symbols-outlined text-lg">
                        {'bolt'}
                      </span>
                      <span>
                        {p.demoBusy
                          ? 'Signing in…'
                          : 'Sign in as the demo operator'}
                      </span>
                    </button>
                    <p className="mt-2 font-caption text-caption text-on-surface-variant">
                      {
                        'Sample data only: a demo company with one plan, four invoices and no real customers.'
                      }
                    </p>
                  </div>
                  <form
                    className="space-y-5"
                    id="loginForm"
                    onSubmit={p.submit}
                  >
                    <div>
                      <label
                        className="block font-label-default text-label-default text-on-surface mb-1.5"
                        htmlFor="email"
                      >
                        {' Email '}
                      </label>
                      <div className="relative flex items-center">
                        <span className="material-symbols-outlined absolute left-3 text-outline text-lg pointer-events-none">
                          {'mail'}
                        </span>
                        <input
                          className="w-full h-10 pl-10 pr-3 rounded-lg bg-surface-container-low text-on-surface font-body-dense text-body-dense placeholder:text-outline focus:outline-none focus:bg-surface-container-lowest focus:shadow-sm transition-colors"
                          id="email"
                          placeholder="alex@company.com"
                          required
                          type="email"
                          name="email"
                          autoComplete="email"
                        />
                      </div>
                    </div>
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label
                          className="block font-label-default text-label-default text-on-surface"
                          htmlFor="password"
                        >
                          {' Password '}
                        </label>
                        <a
                          className="font-label-default text-body-dense text-primary-container hover:text-primary transition-colors"
                          href="/forgot-password"
                        >
                          {' Forgot password? '}
                        </a>
                      </div>
                      <div className="relative flex items-center">
                        <span className="material-symbols-outlined absolute left-3 text-outline text-lg pointer-events-none">
                          {'key'}
                        </span>
                        <input
                          className="w-full h-10 pl-10 pr-10 rounded-lg bg-surface-container-low text-on-surface font-body-dense text-body-dense placeholder:text-outline focus:outline-none focus:bg-surface-container-lowest focus:shadow-sm transition-colors"
                          id="password"
                          placeholder="••••••••••••"
                          required
                          name="password"
                          type={p.showPassword ? 'text' : 'password'}
                          autoComplete="current-password"
                        />
                        <button
                          className="absolute right-3 text-outline hover:text-on-surface p-1 transition-colors flex items-center justify-center"
                          id="togglePassword"
                          type="button"
                          onClick={p.togglePassword}
                          aria-label={
                            p.showPassword ? 'Hide password' : 'Show password'
                          }
                        >
                          <span
                            className="material-symbols-outlined text-lg"
                            id="eyeIcon"
                          >
                            {p.showPassword ? 'visibility_off' : 'visibility'}
                          </span>
                        </button>
                      </div>
                    </div>
                    <div className="flex items-center justify-between pt-1">
                      <label className="flex items-center gap-2.5 cursor-pointer">
                        <input
                          className="w-4 h-4 rounded bg-surface-container-low text-primary-container accent-primary-container cursor-pointer"
                          id="remember"
                          type="checkbox"
                          name="remember"
                        />
                        <span className="font-body-dense text-body-dense text-on-surface-variant select-none">
                          {'Remember this device'}
                        </span>
                      </label>
                    </div>
                    <button
                      className="w-full h-11 rounded-lg bg-primary-container hover:bg-primary text-on-primary font-body-medium text-body-medium shadow-sm transition-colors flex items-center justify-center gap-2"
                      type="submit"
                      disabled={p.busy}
                    >
                      <span>{p.busy ? 'Signing in…' : 'Log in'}</span>
                      <span className="material-symbols-outlined text-base">
                        {'arrow_forward'}
                      </span>
                    </button>
                  </form>
                  <div className="mt-6 pt-5 text-center">
                    <span className="font-body-dense text-body-dense text-on-surface-variant">
                      {"Don't have an account? "}
                    </span>
                    <a
                      className="font-body-medium text-body-dense text-primary-container hover:text-primary transition-colors"
                      href="/signup"
                    >
                      {' Create an account '}
                    </a>
                  </div>
                </div>
                <div className="mt-8 flex items-center justify-between px-2 text-on-surface-variant font-caption text-caption">
                  <div className="flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-secondary"></span>
                    <span>{'Workspace access'}</span>
                  </div>
                  <span>
                    {p.demo ? 'Local demo · no charges' : 'Billing Console'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

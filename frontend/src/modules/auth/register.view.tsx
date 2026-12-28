// Layout and utility classes follow the supplied Stitch screen.
import type { FormEventHandler } from 'react';
interface Props {
  error: string;
  submit: FormEventHandler<HTMLFormElement>;
  password: string;
  setPassword: (value: string) => void;
  showPassword: boolean;
  togglePassword: () => void;
  busy: boolean;
  demo: boolean;
}
export function RegisterView(p: Props) {
  return (
    <div className="bg-background font-body-default text-body-default text-on-surface antialiased">
      <main className="w-full min-h-screen bg-background flex flex-col">
        <div className="flex flex-col w-full">
          <div className="flex flex-col lg:flex-row w-full auth-shell">
            <div className="lg:w-[45%] w-full bg-gradient-to-b from-[#312E81] via-[#3730A3] to-primary-container text-on-primary p-8 lg:p-12 flex flex-col justify-between relative overflow-hidden auth-brand-panel">
              <div className="absolute -top-24 -left-24 w-96 h-96 rounded-full bg-primary/20 blur-3xl pointer-events-none"></div>
              <div className="absolute -bottom-24 -right-24 w-96 h-96 rounded-full bg-secondary-fixed/10 blur-3xl pointer-events-none"></div>
              <div className="relative z-10 auth-brand-mark">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-white/10 backdrop-blur-md flex items-center justify-center shadow-inner">
                    <span
                      className="material-symbols-outlined text-white text-2xl"
                      style={{ fontVariationSettings: "'FILL' 1" }}
                    >
                      {'credit_card'}
                    </span>
                  </div>
                  <div className="flex flex-col">
                    <span className="font-section-title text-section-title font-semibold tracking-tight text-white leading-tight">
                      {'Billing Console'}
                    </span>
                    <span className="text-[11px] uppercase tracking-widest text-primary-fixed-dim/80 font-medium">
                      {'Enterprise Engine'}
                    </span>
                  </div>
                </div>
              </div>
              <div className="relative z-10 py-12 lg:py-0">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 backdrop-blur-sm text-caption font-caption text-primary-fixed mb-6">
                  {'Workspace subscription billing'}
                </div>
                <h1 className="font-display-title text-display-title text-white tracking-tight leading-tight mb-4">
                  {
                    ' Scale subscription billing with complete operational certainty. '
                  }
                </h1>
                <p className="font-body-default text-body-default text-primary-fixed-dim/90 mb-10 max-w-lg leading-relaxed">
                  {
                    'Manage recurring subscriptions, invoices and company billing in one place.'
                  }
                </p>
                <div className="flex flex-col gap-5">
                  <div className="flex items-start gap-3.5 group">
                    <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center shrink-0 mt-0.5 group-hover:bg-white/20 transition-colors">
                      <span
                        className="material-symbols-outlined text-primary-fixed text-lg"
                        style={{ fontVariationSettings: "'FILL' 1" }}
                      >
                        {'sync_alt'}
                      </span>
                    </div>
                    <div className="flex flex-col">
                      <span className="font-body-medium text-body-medium text-white">
                        {'Stripe checkout and billing portal'}
                      </span>
                      <span className="font-caption text-caption text-primary-fixed-dim/75">
                        {'Manage checkout and payment methods through Stripe'}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-start gap-3.5 group">
                    <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center shrink-0 mt-0.5 group-hover:bg-white/20 transition-colors">
                      <span
                        className="material-symbols-outlined text-primary-fixed text-lg"
                        style={{ fontVariationSettings: "'FILL' 1" }}
                      >
                        {'speed'}
                      </span>
                    </div>
                    <div className="flex flex-col">
                      <span className="font-body-medium text-body-medium text-white">
                        {'Workspace seats and entitlements'}
                      </span>
                      <span className="font-caption text-caption text-primary-fixed-dim/75">
                        {
                          'Plan features and seat limits reflect your subscription'
                        }
                      </span>
                    </div>
                  </div>
                  <div className="flex items-start gap-3.5 group">
                    <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center shrink-0 mt-0.5 group-hover:bg-white/20 transition-colors">
                      <span
                        className="material-symbols-outlined text-primary-fixed text-lg"
                        style={{ fontVariationSettings: "'FILL' 1" }}
                      >
                        {'verified_user'}
                      </span>
                    </div>
                    <div className="flex flex-col">
                      <span className="font-body-medium text-body-medium text-white">
                        {'Tenant-scoped invoices'}
                      </span>
                      <span className="font-caption text-caption text-primary-fixed-dim/75">
                        {'View invoice items and linked payments'}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="mt-12 p-4 rounded-xl bg-white/5 backdrop-blur-md flex items-center justify-between">
                  <div className="flex flex-col">
                    <span className="font-mono-data text-mono-data text-white font-semibold">
                      {'3'}
                    </span>
                    <span className="font-caption text-caption text-primary-fixed-dim">
                      {'Example tiers'}
                    </span>
                  </div>
                  <div className="h-8 w-px bg-white/10"></div>
                  <div className="flex flex-col">
                    <span className="font-mono-data text-mono-data text-white font-semibold">
                      {'2'}
                    </span>
                    <span className="font-caption text-caption text-primary-fixed-dim">
                      {'Billing cadences'}
                    </span>
                  </div>
                  <div className="h-8 w-px bg-white/10"></div>
                  <div className="flex flex-col">
                    <span className="font-mono-data text-mono-data text-white font-semibold">
                      {'1'}
                    </span>
                    <span className="font-caption text-caption text-primary-fixed-dim">
                      {'Workspace console'}
                    </span>
                  </div>
                </div>
              </div>
              <div className="relative z-10 pt-8 flex items-center justify-between text-caption font-caption text-primary-fixed-dim/80">
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-sm">
                    {'lock'}
                  </span>
                  <span>{'Company billing console'}</span>
                </div>
                <span>{'Payment setup via Stripe'}</span>
              </div>
            </div>
            <div className="lg:w-[55%] w-full bg-slate-50 flex items-center justify-center p-6 md:p-12 auth-scroll">
              <div className="w-full max-w-lg bg-white rounded-xl shadow-sm p-6 sm:p-8">
                <div className="mb-6">
                  <div className="flex items-center justify-between mb-2">
                    <h2 className="font-page-title text-page-title text-slate-900 tracking-tight">
                      {' Create your company account '}
                    </h2>
                  </div>
                  <p className="font-body-dense text-body-dense text-slate-500">
                    {'Create a workspace, then choose a billing plan.'}
                  </p>
                </div>
                <form className="flex flex-col gap-4" onSubmit={p.submit}>
                  <div className="flex flex-col">
                    <label
                      className="font-label-default text-label-default text-slate-700 mb-1.5 flex items-center justify-between"
                      htmlFor="company_name"
                    >
                      <span>{'Company name'}</span>
                      <span className="text-caption text-slate-400 font-normal">
                        {'Legal entity'}
                      </span>
                    </label>
                    <div className="relative">
                      <input
                        className="w-full h-10 px-3 bg-white rounded-lg font-body-dense text-body-dense text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-primary-container shadow-sm bg-slate-50/50"
                        id="company_name"
                        placeholder="Acme Systems, Inc."
                        type="text"
                        name="companyName"
                        autoComplete="organization"
                        required
                      />
                    </div>
                  </div>
                  <div className="flex flex-col">
                    <label
                      className="font-label-default text-label-default text-slate-700 mb-1.5"
                      htmlFor="billing_email"
                    >
                      {' Company billing email '}
                      <span className="text-slate-400 font-normal">
                        {'(optional)'}
                      </span>
                    </label>
                    <div className="relative">
                      <input
                        className="w-full h-10 px-3 bg-white rounded-lg font-body-dense text-body-dense text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-primary-container shadow-sm bg-slate-50/50"
                        id="billing_email"
                        placeholder="invoices@acme.com"
                        type="email"
                        name="companyEmail"
                        autoComplete="email"
                      />
                    </div>
                    <span className="font-caption text-caption text-slate-500 mt-1">
                      {'Defaults to your email'}
                    </span>
                  </div>
                  <div className="flex flex-col">
                    <label
                      className="font-label-default text-label-default text-slate-700 mb-1.5"
                      htmlFor="full_name"
                    >
                      {' Your full name '}
                    </label>
                    <div className="relative">
                      <input
                        className="w-full h-10 px-3 bg-white rounded-lg font-body-dense text-body-dense text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-primary-container shadow-sm bg-slate-50/50"
                        id="full_name"
                        placeholder="Jordan Taylor"
                        type="text"
                        name="name"
                        autoComplete="name"
                        required
                      />
                    </div>
                  </div>
                  <div className="flex flex-col">
                    <label
                      className="font-label-default text-label-default text-slate-700 mb-1.5 flex items-center justify-between"
                      htmlFor="work_email"
                    >
                      <span>{'Work email'}</span>
                    </label>
                    <div className="relative">
                      <input
                        id="work_email"
                        placeholder="sara@company.com"
                        type="email"
                        name="email"
                        autoComplete="email"
                        required
                        className={
                          p.error
                            ? 'w-full h-10 px-3 bg-red-50/30 rounded-lg text-body-dense ring-1 ring-error'
                            : 'w-full h-10 px-3 bg-white rounded-lg font-body-dense text-body-dense shadow-sm'
                        }
                      />
                      {p.error && (
                        <div className="absolute right-3 top-2.5 text-error flex items-center">
                          <span
                            className="material-symbols-outlined text-lg"
                            style={{ fontVariationSettings: "'FILL' 1" }}
                          >
                            {'error'}
                          </span>
                        </div>
                      )}
                    </div>
                    {!!p.error && (
                      <div
                        className="flex items-center gap-1.5 text-error mt-1.5 font-caption-medium text-caption-medium"
                        role="alert"
                      >
                        <span className="material-symbols-outlined text-sm">
                          {'warning'}
                        </span>
                        <span>{p.error}</span>
                      </div>
                    )}
                  </div>
                  <div className="flex flex-col">
                    <label
                      className="font-label-default text-label-default text-slate-700 mb-1.5"
                      htmlFor="password_input"
                    >
                      {' Password '}
                    </label>
                    <div className="relative">
                      <input
                        className="w-full h-10 pl-3 pr-10 bg-white rounded-lg font-body-dense text-body-dense text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-primary-container shadow-sm bg-slate-50/50"
                        id="password_input"
                        placeholder="Enter a secure password"
                        name="password"
                        type={p.showPassword ? 'text' : 'password'}
                        required
                        minLength={8}
                        maxLength={72}
                        autoComplete="new-password"
                        onChange={(e) => p.setPassword(e.target.value)}
                      />
                      <button
                        className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600 p-1 flex items-center focus:outline-none"
                        id="toggle_password"
                        type="button"
                        onClick={p.togglePassword}
                        aria-label={
                          p.showPassword ? 'Hide password' : 'Show password'
                        }
                      >
                        <span
                          className="material-symbols-outlined text-lg"
                          id="eye_icon"
                        >
                          {p.showPassword ? 'visibility_off' : 'visibility'}
                        </span>
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mt-2.5">
                      <div className="flex items-center gap-1.5 text-emerald-600 font-caption-medium text-caption-medium">
                        <span className="material-symbols-outlined text-sm font-bold">
                          {p.password.length >= 8
                            ? 'check_circle'
                            : 'radio_button_unchecked'}
                        </span>
                        <span>{'At least 8 characters'}</span>
                      </div>
                      <div className="flex items-center gap-1.5 text-emerald-600 font-caption-medium text-caption-medium">
                        <span className="material-symbols-outlined text-sm font-bold">
                          {/[A-Za-z]/.test(p.password)
                            ? 'check_circle'
                            : 'radio_button_unchecked'}
                        </span>
                        <span>{'Contains a letter'}</span>
                      </div>
                      <div className="flex items-center gap-1.5 text-emerald-600 font-caption-medium text-caption-medium">
                        <span className="material-symbols-outlined text-sm font-bold">
                          {/\d/.test(p.password)
                            ? 'check_circle'
                            : 'radio_button_unchecked'}
                        </span>
                        <span>{'Contains a number'}</span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-start gap-2.5 mt-2">
                    <input
                      className="w-4 h-4 rounded text-primary-container focus:ring-primary-container mt-0.5 cursor-pointer accent-primary-container"
                      id="terms_agree"
                      type="checkbox"
                      required
                    />
                    <label
                      className="font-caption text-caption text-slate-600 leading-snug cursor-pointer select-none"
                      htmlFor="terms_agree"
                    >
                      {
                        'I understand that a paid subscription starts only after checkout.'
                      }
                    </label>
                  </div>
                  <button
                    className="w-full h-11 bg-primary-container hover:bg-indigo-700 active:bg-indigo-800 text-white font-body-medium text-body-medium rounded-lg mt-4 shadow-sm flex items-center justify-center gap-2 transition-all cursor-pointer focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-container"
                    type="submit"
                    disabled={p.busy}
                  >
                    <span>
                      {p.busy ? 'Creating account…' : 'Create account'}
                    </span>
                    <span className="material-symbols-outlined text-lg">
                      {'arrow_forward'}
                    </span>
                  </button>
                  <div className="text-center mt-3">
                    <p className="font-body-dense text-body-dense text-slate-600">
                      {' Already have an account? '}
                      <a
                        className="text-primary-container font-medium hover:underline ml-1"
                        href="/login"
                      >
                        {'Log in'}
                      </a>
                    </p>
                  </div>
                </form>
                <div className="mt-6 pt-4 bg-slate-50 rounded-lg p-3 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                    <span className="font-caption text-caption text-slate-600">
                      {p.demo
                        ? 'Local sandbox · no payment collected'
                        : 'Choose your plan after sign-up'}
                    </span>
                  </div>
                  <span className="font-caption-medium text-caption-medium text-slate-400">
                    {'Billing Console'}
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

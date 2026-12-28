// Layout and utility classes follow the supplied Stitch screen.
import type { WorkspaceViewProps } from '../../components/workspace';
import type { Plan, Interval } from '../../api/contracts';
import { providerName, useProvider } from '../../components/use-provider';
import { money, cadence, featureLabels } from './format';
interface Props extends WorkspaceViewProps {
  plans: Plan[];
  interval: Interval;
  setInterval: (interval: Interval) => void;
  checkout: (id: string) => void;
  waiting: string;
  error: string;
}
export function FirstPlanView(p: Props) {
  const provider = useProvider();
  return (
    <div className="bg-surface font-body-default text-on-surface antialiased workspace-frame">
      <aside className="fixed left-0 top-0 h-full w-[240px] bg-surface-container-lowest border-r border-[#E2E8F0] z-50 flex flex-col justify-between workspace-sidebar">
        <div className="flex flex-col">
          <div className="h-16 px-space-md flex items-center gap-space-sm border-b border-[#E2E8F0]">
            <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center text-on-primary shadow-sm">
              <span className="material-symbols-outlined text-[20px]">
                {'receipt_long'}
              </span>
            </div>
            <span className="font-section-title text-section-title tracking-tight text-on-surface">
              {'Billing Console'}
            </span>
          </div>
          <nav className="flex flex-col gap-1 p-space-sm">
            <a
              className="flex items-center gap-space-sm px-space-sm py-2 rounded-lg font-body-medium text-body-medium text-on-surface-variant hover:bg-surface-container hover:text-on-surface transition-colors"
              href="/overview"
            >
              <span className="material-symbols-outlined text-[20px]">
                {'grid_view'}
              </span>
              <span>{'Overview'}</span>
            </a>
            <a
              aria-current="page"
              className="flex items-center gap-space-sm px-space-sm py-2 rounded-lg transition-colors bg-primary-container text-on-primary font-semibold shadow-sm"
              href="/subscription"
            >
              <span className="material-symbols-outlined text-[20px]">
                {'credit_card'}
              </span>
              <span>{'Subscription'}</span>
            </a>
            <a
              className="flex items-center gap-space-sm px-space-sm py-2 rounded-lg font-body-medium text-body-medium text-on-surface-variant hover:bg-surface-container hover:text-on-surface transition-colors"
              href="/invoices"
            >
              <span className="material-symbols-outlined text-[20px]">
                {'description'}
              </span>
              <span>{'Invoices'}</span>
            </a>
            <a
              className="flex items-center gap-space-sm px-space-sm py-2 rounded-lg font-body-medium text-body-medium text-on-surface-variant hover:bg-surface-container hover:text-on-surface transition-colors"
              href="/payments"
            >
              <span className="material-symbols-outlined text-[20px]">
                {'payments'}
              </span>
              <span>{'Payments'}</span>
            </a>
            <a
              className="flex items-center gap-space-sm px-space-sm py-2 rounded-lg font-body-medium text-body-medium text-on-surface-variant hover:bg-surface-container hover:text-on-surface transition-colors"
              href="/team"
            >
              <span className="material-symbols-outlined text-[20px]">
                {'group'}
              </span>
              <span>{'Team'}</span>
            </a>
            <a
              className="flex items-center gap-space-sm px-space-sm py-2 rounded-lg font-body-medium text-body-medium text-on-surface-variant hover:bg-surface-container hover:text-on-surface transition-colors"
              href="/audit-log"
            >
              <span className="material-symbols-outlined text-[20px]">
                {'history'}
              </span>
              <span>{'Audit log'}</span>
            </a>
            <a
              className="flex items-center gap-space-sm px-space-sm py-2 rounded-lg font-body-medium text-body-medium text-on-surface-variant hover:bg-surface-container hover:text-on-surface transition-colors"
              href="/settings"
            >
              <span className="material-symbols-outlined text-[20px]">
                {'settings'}
              </span>
              <span>{'Settings'}</span>
            </a>
          </nav>
        </div>
        <div className="p-space-sm border-t border-[#E2E8F0]">
          <div className="flex items-center justify-between p-2 rounded-lg bg-surface-container-low">
            <div className="flex items-center gap-2 overflow-hidden">
              <span className="material-symbols-outlined text-secondary text-[20px]">
                {'dns'}
              </span>
              <div className="flex flex-col truncate">
                <span className="font-caption-medium text-caption-medium text-on-surface truncate">
                  {'Billing Console'}
                </span>
                <span className="font-caption text-caption text-secondary">
                  {p.demo ? 'Local simulator' : 'Workspace'}
                </span>
              </div>
            </div>
            <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
          </div>
        </div>
      </aside>
      <div className="pl-[240px] workspace-content">
        <header className="fixed top-0 left-[240px] right-0 h-16 bg-surface-container-lowest border-b border-[#E2E8F0] z-40 px-space-lg flex items-center justify-between workspace-header">
          <div className="flex items-center gap-space-sm">
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[#E2E8F0] bg-surface-container-lowest shadow-sm hover:border-outline-variant cursor-pointer transition-colors">
              <span className="material-symbols-outlined text-primary text-[18px]">
                {'domain'}
              </span>
              <span className="font-body-medium text-body-medium text-on-surface font-semibold">
                {p.me.company.name}
              </span>
              <span className="material-symbols-outlined text-secondary text-[16px]">
                {'unfold_more'}
              </span>
            </div>
            <span className="text-outline-variant">{'/'}</span>
            <span className="font-body-medium text-body-medium text-on-surface-variant">
              {'Console'}
            </span>
          </div>
          <div className="flex items-center gap-space-md">
            <div className="flex items-center gap-space-sm pl-space-md border-l border-[#E2E8F0] workspace-identity">
              <div className="flex flex-col items-end">
                <span className="font-body-medium text-body-medium text-on-surface leading-tight">
                  {p.me.name ?? p.me.email}
                </span>
                <span className="font-caption-medium text-caption-medium px-2 py-0.5 rounded-full bg-secondary-fixed text-on-secondary-fixed-variant leading-none mt-0.5">
                  {p.me.role === 'USER' ? 'Member' : 'Admin'}
                </span>
              </div>
              <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center">
                <span className="material-symbols-outlined text-on-primary text-[18px]">
                  {'person'}
                </span>
              </div>
              <button
                type="button"
                className="workspace-logout"
                onClick={p.logout}
                aria-label="Sign out"
                title="Sign out"
              >
                <span className="material-symbols-outlined">logout</span>
              </button>
            </div>
          </div>
        </header>
        <main className="relative pt-16 w-full px-8 bg-surface min-h-screen workspace-main">
          <div className="flex flex-col w-full pb-16">
            <div className="relative w-full overflow-hidden pointer-events-none">
              <div className="absolute -top-32 left-1/2 -translate-x-1/2 w-[720px] h-72 bg-gradient-to-b from-primary/10 via-primary/5 to-transparent blur-3xl opacity-70"></div>
            </div>
            <section className="relative z-10 flex flex-col items-center text-center max-w-3xl mx-auto pt-6 px-4">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-surface-container-high text-primary shadow-sm mb-4">
                <span className="material-symbols-outlined text-[16px]">
                  {'verified'}
                </span>
                <span className="font-caption-medium text-caption-medium tracking-wide uppercase">
                  {'Workspace Onboarding Step 1 of 2'}
                </span>
              </div>
              <h1 className="font-display-title text-display-title text-on-surface tracking-tight mb-3">
                {`Welcome to Billing Console, ${p.me.company.name} `}
                <span className="material-symbols-outlined inline-block text-[.85em] align-middle text-primary">
                  {'waving_hand'}
                </span>
              </h1>
              <p className="font-body-default text-body-default text-on-surface-variant max-w-xl mx-auto mb-6">
                {
                  'Pick a plan to activate your workspace. Billing terms are shown at checkout.'
                }
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3 text-on-surface">
                <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface-container-lowest shadow-sm">
                  <span className="material-symbols-outlined text-primary text-[18px]">
                    {'event_available'}
                  </span>
                  <span className="font-caption-medium text-caption-medium">
                    {'Trial terms shown when offered'}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface-container-lowest shadow-sm">
                  <span className="material-symbols-outlined text-primary text-[18px]">
                    {'bolt'}
                  </span>
                  <span className="font-caption-medium text-caption-medium">
                    {'Manage your subscription online'}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface-container-lowest shadow-sm">
                  <span className="material-symbols-outlined text-primary text-[18px]">
                    {'lock_open'}
                  </span>
                  <span className="font-caption-medium text-caption-medium">
                    {'Billing terms shown at checkout'}
                  </span>
                </div>
              </div>
            </section>
            <section className="relative z-10 flex justify-center my-10">
              <div className="inline-flex p-1 rounded-xl bg-surface-container-high shadow-inner">
                <button
                  id="toggle-monthly"
                  onClick={() => p.setInterval('MONTH')}
                  aria-pressed={p.interval === 'MONTH'}
                  className={
                    'flex items-center gap-2 px-5 py-2 rounded-lg font-body-medium text-body-medium transition-all ' +
                    (p.interval === 'MONTH'
                      ? 'shadow-sm bg-surface-container-lowest text-on-surface'
                      : 'text-on-surface-variant hover:text-on-surface')
                  }
                >
                  <span>{'Monthly billing'}</span>
                </button>
                <button
                  id="toggle-annual"
                  onClick={() => p.setInterval('YEAR')}
                  aria-pressed={p.interval === 'YEAR'}
                  className={
                    'flex items-center gap-2 px-5 py-2 rounded-lg font-body-medium text-body-medium transition-all ' +
                    (p.interval === 'YEAR'
                      ? 'shadow-sm bg-surface-container-lowest text-on-surface'
                      : 'text-on-surface-variant hover:text-on-surface')
                  }
                >
                  <span>{'Annual billing'}</span>
                </button>
              </div>
              {p.error && (
                <p role="alert" className="text-center text-error p-3">
                  {p.error}
                </p>
              )}
            </section>
            <section className="relative z-10 grid grid-cols-1 md:grid-cols-3 gap-6 max-w-6xl mx-auto w-full items-stretch px-2 sm:px-4">
              {p.plans.length ? (
                p.plans.map((plan, index) =>
                  index === 1 ? (
                    <div
                      className="flex flex-col justify-between p-6 sm:p-8 rounded-xl bg-surface-container-lowest shadow-xl relative -mt-0 md:-mt-4 bg-gradient-to-b from-primary-fixed/30 via-surface-container-lowest to-surface-container-lowest"
                      key={plan.id}
                    >
                      <div className="absolute -top-3 left-1/2 -translate-x-1/2 flex items-center gap-2 z-20">
                        <span className="px-3 py-0.5 rounded-full bg-primary text-on-primary font-caption-medium text-caption-medium shadow-md flex items-center gap-1">
                          <span className="material-symbols-outlined text-[14px]">
                            {'auto_awesome'}
                          </span>
                          {' Featured '}
                        </span>
                        {!!plan.trialDays && (
                          <span className="px-2.5 py-0.5 rounded-full bg-secondary-container text-on-secondary-container font-caption-medium text-caption-medium shadow-sm">{`${plan.trialDays}-day trial`}</span>
                        )}
                      </div>
                      <div className="pt-2">
                        <div className="flex items-center justify-between mb-4">
                          <span className="font-caption-medium text-caption-medium uppercase tracking-wider text-primary font-semibold">
                            {'Scaling Operations'}
                          </span>
                          <span className="material-symbols-outlined text-primary text-[22px]">
                            {'rocket_launch'}
                          </span>
                        </div>
                        <h3 className="font-section-title text-section-title text-on-surface mb-2">
                          {plan.name}
                        </h3>
                        <p className="font-body-dense text-body-dense text-on-surface-variant min-h-[40px]">
                          {plan.description ?? 'Recurring subscription'}
                        </p>
                        <div className="mt-6 mb-6 flex items-baseline gap-1.5">
                          <span className="font-display-title text-display-title text-on-surface tracking-tight">
                            {money(plan.unitAmount, plan.currency)}
                          </span>
                          <span className="font-body-dense text-body-dense text-secondary">
                            {cadence(plan.interval)}
                          </span>
                        </div>
                        <div className="h-px bg-surface-container-high mb-6"></div>
                        <ul className="flex flex-col gap-3.5 mb-8">
                          {featureLabels(plan.features).map((feature) => (
                            <li
                              className="flex items-start gap-2.5"
                              key={feature}
                            >
                              <span className="material-symbols-outlined text-primary text-[18px] shrink-0 mt-0.5">
                                {'check_circle'}
                              </span>
                              <span className="font-body-dense text-body-dense text-on-surface font-medium">
                                {feature}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                      <button
                        className="w-full h-11 px-4 rounded-lg bg-primary text-on-primary font-body-medium text-body-medium shadow-md opacity-95 cursor-not-allowed flex items-center justify-center gap-3 transition-all"
                        type="button"
                        onClick={() => p.checkout(plan.id)}
                        disabled={!!p.waiting}
                      >
                        <span className="font-medium tracking-tight">
                          {p.waiting === plan.id
                            ? 'Redirecting to checkout…'
                            : 'Continue to checkout'}
                        </span>
                      </button>
                    </div>
                  ) : index === 2 ? (
                    <div
                      className="flex flex-col justify-between p-6 sm:p-8 rounded-xl bg-surface-container-lowest shadow-sm hover:shadow-md transition-shadow relative"
                      key={plan.id}
                    >
                      <div>
                        <div className="flex items-center justify-between mb-4">
                          <span className="px-2.5 py-0.5 rounded-full bg-surface-container text-on-surface font-caption-medium text-caption-medium">
                            {'Enterprise scale'}
                          </span>
                          <span className="material-symbols-outlined text-secondary text-[20px]">
                            {'corporate_fare'}
                          </span>
                        </div>
                        <h3 className="font-section-title text-section-title text-on-surface mb-2">
                          {plan.name}
                        </h3>
                        <p className="font-body-dense text-body-dense text-on-surface-variant min-h-[40px]">
                          {plan.description ?? 'Recurring subscription'}
                        </p>
                        <div className="mt-6 mb-6 flex items-baseline gap-1.5">
                          <span className="font-display-title text-display-title text-on-surface tracking-tight">
                            {money(plan.unitAmount, plan.currency)}
                          </span>
                          <span className="font-body-dense text-body-dense text-secondary">
                            {cadence(plan.interval)}
                          </span>
                        </div>
                        <div className="h-px bg-surface-container mb-6"></div>
                        <ul className="flex flex-col gap-3.5 mb-8">
                          {featureLabels(plan.features).map((feature) => (
                            <li
                              className="flex items-start gap-2.5"
                              key={feature}
                            >
                              <span className="material-symbols-outlined text-primary text-[18px] shrink-0 mt-0.5">
                                {'check_circle'}
                              </span>
                              <span className="font-body-dense text-body-dense text-on-surface">
                                {feature}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                      <button
                        className="w-full h-10 px-4 rounded-lg bg-surface-container-lowest text-on-surface font-body-medium text-body-medium shadow-sm hover:bg-surface-container transition-colors flex items-center justify-center gap-2"
                        type="button"
                        onClick={() => p.checkout(plan.id)}
                        disabled={!!p.waiting}
                      >
                        <span>
                          {p.waiting === plan.id
                            ? 'Redirecting to checkout…'
                            : 'Continue to checkout'}
                        </span>
                        <span className="material-symbols-outlined text-[16px]">
                          {'arrow_forward'}
                        </span>
                      </button>
                    </div>
                  ) : (
                    <div
                      className="flex flex-col justify-between p-6 sm:p-8 rounded-xl bg-surface-container-lowest shadow-sm hover:shadow-md transition-shadow relative"
                      key={plan.id}
                    >
                      <div>
                        <div className="flex items-center justify-between mb-4">
                          <span className="font-caption-medium text-caption-medium uppercase tracking-wider text-secondary">
                            {'Individual'}
                          </span>
                          <span className="material-symbols-outlined text-secondary text-[20px]">
                            {'person_outline'}
                          </span>
                        </div>
                        <h3 className="font-section-title text-section-title text-on-surface mb-2">
                          {plan.name}
                        </h3>
                        <p className="font-body-dense text-body-dense text-on-surface-variant min-h-[40px]">
                          {plan.description ?? 'Recurring subscription'}
                        </p>
                        <div className="mt-6 mb-6 flex items-baseline gap-1.5">
                          <span className="font-display-title text-display-title text-on-surface tracking-tight">
                            {money(plan.unitAmount, plan.currency)}
                          </span>
                          <span className="font-body-dense text-body-dense text-secondary">
                            {cadence(plan.interval)}
                          </span>
                        </div>
                        <div className="h-px bg-surface-container mb-6"></div>
                        <ul className="flex flex-col gap-3.5 mb-8">
                          {featureLabels(plan.features).map((feature) => (
                            <li
                              className="flex items-start gap-2.5"
                              key={feature}
                            >
                              <span className="material-symbols-outlined text-primary text-[18px] shrink-0 mt-0.5">
                                {'check_circle'}
                              </span>
                              <span className="font-body-dense text-body-dense text-on-surface">
                                {feature}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                      <button
                        className="w-full h-10 px-4 rounded-lg bg-surface-container-lowest text-on-surface font-body-medium text-body-medium shadow-sm hover:bg-surface-container transition-colors flex items-center justify-center gap-2"
                        type="button"
                        onClick={() => p.checkout(plan.id)}
                        disabled={!!p.waiting}
                      >
                        <span>
                          {p.waiting === plan.id
                            ? 'Redirecting to checkout…'
                            : 'Continue to checkout'}
                        </span>
                        <span className="material-symbols-outlined text-[16px]">
                          {'arrow_forward'}
                        </span>
                      </button>
                    </div>
                  ),
                )
              ) : (
                <div className="col-span-full p-8 text-center rounded-xl bg-surface-container-lowest">
                  No plans for this billing interval.
                </div>
              )}
            </section>
            <section className="relative z-10 max-w-4xl mx-auto w-full mt-12 px-4 flex flex-col items-center">
              <div className="w-full p-5 sm:p-6 rounded-xl bg-surface-container-low shadow-sm flex flex-col items-center text-center gap-3">
                <div className="flex items-center gap-2 text-on-surface">
                  <span className="material-symbols-outlined text-primary text-[20px]">
                    {'lock'}
                  </span>
                  <p className="font-body-medium text-body-medium">
                    {p.demo
                      ? ' Local simulation of '
                      : ' Secure checkout powered by '}
                    <span className="font-semibold text-primary">
                      {p.demo ? 'Stripe' : providerName(provider)}
                    </span>
                    {p.demo ? ' Checkout.' : '.'}
                  </p>
                </div>
                <p className="font-caption text-caption text-on-surface-variant max-w-2xl">
                  {p.demo
                    ? 'Local checkout simulator. No card is collected or charged.'
                    : (provider?.note ??
                      'Billing dates and any trial are shown before you subscribe.')}
                </p>
              </div>
            </section>
          </div>
        </main>
      </div>
      <div className="workspace-mobile-dock">
        {p.demo && (
          <div
            className="workspace-mobile-simulation"
            aria-label="Local simulator, no charges"
          >
            LOCAL SIMULATION
          </div>
        )}
        <nav className="workspace-mobile" aria-label="Mobile workspace">
          <a href="/overview">Overview</a>
          <a href="/subscription">Subscription</a>
          <a href="/invoices">Invoices</a>
        </nav>
      </div>
    </div>
  );
}

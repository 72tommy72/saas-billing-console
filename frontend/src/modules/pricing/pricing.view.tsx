// Layout and utility classes follow the supplied Stitch public pricing page.
import type { Plan } from '../../api/contracts';
import { cadence, featureLabels, money } from '../billing/format';

export function PricingView({
  plans,
  annual,
  toggleAnnual,
}: {
  plans: Plan[];
  annual: boolean;
  toggleAnnual: () => void;
}) {
  const monthly = plans.filter((plan) => plan.interval === 'MONTH');
  const yearly = plans.filter((plan) => plan.interval === 'YEAR');
  const shown = monthly.map((plan) => {
    if (!annual) return plan;
    const match = yearly.find(
      (entry) => entry.name.replace(/ Annual$/, '') === plan.name,
    );
    return match ?? plan;
  });
  const featured = shown.find((plan) => plan.name === 'Pro') ?? shown[1];
  return (
    <div className="min-h-screen bg-background font-body-default text-on-surface">
      <header className="border-b border-surface-container-highest bg-surface-container-lowest">
        <div className="max-w-6xl mx-auto px-space-lg h-16 flex items-center justify-between">
          <div className="flex items-center gap-space-md">
            <a className="flex items-center gap-space-sm" href="/">
              <span className="w-8 h-8 rounded-lg bg-primary text-on-primary flex items-center justify-center">
                <span className="material-symbols-outlined text-[20px]">
                  {'credit_card'}
                </span>
              </span>
              <span className="font-section-title text-section-title">
                {'Billing Console'}
              </span>
            </a>
            <nav className="hidden sm:flex items-center gap-space-md font-body-medium text-body-medium">
              <a className="text-primary" href="/pricing">
                {'Pricing'}
              </a>
            </nav>
          </div>
          <div className="flex items-center gap-space-sm">
            <a
              className="h-9 px-space-md rounded-lg font-body-medium text-body-medium text-on-surface inline-flex items-center hover:bg-surface-container"
              href="/login"
            >
              {'Log in'}
            </a>
            <a
              className="h-9 px-space-md rounded-lg bg-primary text-on-primary font-body-medium text-body-medium inline-flex items-center"
              href="/signup"
            >
              {'Start free trial'}
            </a>
          </div>
        </div>
      </header>
      <main className="max-w-6xl mx-auto px-space-lg py-space-xl flex flex-col gap-space-xl">
        <div className="flex flex-col items-center text-center gap-space-sm">
          <span className="inline-flex items-center gap-space-xs px-space-sm py-1 rounded-full bg-secondary-container/60 font-caption-medium text-caption-medium text-on-surface-variant">
            <span className="material-symbols-outlined text-[16px] text-primary">
              {'lock'}
            </span>
            {'Payments taken on the provider\'s hosted checkout page'}
          </span>
          <h1 className="font-display-title text-display-title text-on-surface">
            {'Simple pricing that grows with your team'}
          </h1>
          <p className="font-body-dense text-body-dense text-on-surface-variant max-w-2xl">
            {
              'Start with a free trial. Change or cancel anytime with predictable, automated billing governance.'
            }
          </p>
          <div
            className="inline-flex items-center p-1 rounded-xl bg-surface-container-low"
            role="group"
            aria-label="Billing period"
          >
            <button
              type="button"
              aria-pressed={!annual}
              className={
                'h-9 px-space-md rounded-lg font-body-medium text-body-medium ' +
                (!annual
                  ? 'bg-surface-container-lowest text-primary shadow-sm'
                  : 'text-on-surface-variant')
              }
              onClick={() => annual && toggleAnnual()}
            >
              {'Monthly billing'}
            </button>
            <button
              type="button"
              aria-pressed={annual}
              className={
                'h-9 px-space-md rounded-lg font-body-medium text-body-medium inline-flex items-center gap-space-xs ' +
                (annual
                  ? 'bg-surface-container-lowest text-primary shadow-sm'
                  : 'text-on-surface-variant')
              }
              onClick={() => !annual && toggleAnnual()}
            >
              {'Annual billing'}
              <span className="px-space-xs py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-caption text-caption">
                {'Save 20%'}
              </span>
            </button>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-space-lg items-start">
          {shown.map((plan) => {
            const isFeatured = plan.id === featured?.id;
            return (
              <section
                key={plan.id}
                className={
                  'rounded-xl bg-surface-container-lowest shadow-sm p-space-lg flex flex-col gap-space-md ' +
                  (isFeatured ? 'ring-2 ring-primary' : '')
                }
              >
                <div className="flex items-center justify-between gap-space-xs">
                  <h2 className="font-section-title text-section-title text-on-surface">
                    {plan.name.replace(/ Annual$/, '')}
                  </h2>
                  {isFeatured ? (
                    <span className="px-space-sm py-0.5 rounded-full bg-primary text-on-primary font-caption-medium text-caption-medium">
                      {'Most popular'}
                    </span>
                  ) : (
                    <span className="px-space-sm py-0.5 rounded-full bg-surface-container font-caption-medium text-caption-medium text-on-surface-variant">
                      {plan.name === 'Business' ? 'Enterprise scale' : 'Entry'}
                    </span>
                  )}
                </div>
                <p className="font-body-dense text-body-dense text-on-surface-variant">
                  {plan.description ?? ''}
                </p>
                <p className="font-page-title text-page-title text-on-surface font-mono-data">
                  {money(plan.unitAmount, plan.currency)}
                  <span className="font-caption text-caption text-on-surface-variant">
                    {cadence(plan.interval)}
                  </span>
                </p>
                <ul className="flex flex-col gap-space-xs font-body-dense text-body-dense text-on-surface-variant">
                  {featureLabels(plan.features).map((label) => (
                    <li
                      key={label}
                      className="inline-flex items-start gap-space-xs"
                    >
                      <span className="material-symbols-outlined text-[16px] text-primary">
                        {'check_circle'}
                      </span>
                      {label}
                    </li>
                  ))}
                </ul>
                <a
                  className={
                    'h-10 rounded-lg font-body-medium text-body-medium inline-flex items-center justify-center ' +
                    (isFeatured
                      ? 'bg-primary text-on-primary'
                      : 'bg-surface-container-low text-on-surface hover:bg-surface-container')
                  }
                  href="/signup"
                >
                  {isFeatured && plan.trialDays
                    ? `Start ${plan.trialDays}-day trial`
                    : 'Choose plan'}
                </a>
              </section>
            );
          })}
        </div>
        <div className="rounded-xl bg-surface-container-low px-space-lg py-space-md flex flex-col gap-space-sm sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-space-sm">
            <span className="w-9 h-9 rounded-lg bg-surface-container-lowest text-primary flex items-center justify-center">
              <span className="material-symbols-outlined text-[20px]">
                {'verified_user'}
              </span>
            </span>
            <p className="font-body-dense text-body-dense text-on-surface">
              {
                'Card data never touches these servers. Payments and tax are handled by the payment provider.'
              }
            </p>
          </div>
          <span className="font-caption text-caption text-on-surface-variant">
            {'Prices shown per plan currency · cancel anytime'}
          </span>
        </div>
        <section className="max-w-3xl mx-auto w-full flex flex-col gap-space-sm">
          <h2 className="font-section-title text-section-title text-on-surface text-center">
            {'Frequently asked questions'}
          </h2>
          {[
            [
              'Can I change plans later?',
              'Yes. Upgrades and downgrades are handled from the console; upgrades take effect immediately with prorated charges.',
            ],
            [
              'What happens when my trial ends?',
              'The subscription starts charging the plan price unless you cancel before the trial ends.',
            ],
            [
              'How are payments processed?',
              'The payment provider handles the card, receipts and dunning. This console only records what the provider reports.',
            ],
          ].map(([question, answer]) => (
            <details
              key={question}
              className="rounded-xl bg-surface-container-lowest shadow-sm px-space-lg py-space-md"
            >
              <summary className="font-body-medium text-body-medium text-on-surface cursor-pointer">
                {question}
              </summary>
              <p className="font-body-dense text-body-dense text-on-surface-variant mt-space-xs">
                {answer}
              </p>
            </details>
          ))}
        </section>
      </main>
      <footer className="border-t border-surface-container-highest mt-space-xl">
        <div className="max-w-6xl mx-auto px-space-lg py-space-md flex flex-col gap-space-xs sm:flex-row sm:items-center sm:justify-between font-caption text-caption text-on-surface-variant">
          <span>{'© 2026 Billing Console'}</span>
          <span>{'Card data never stored · payments handled by the provider'}</span>
        </div>
      </footer>
    </div>
  );
}

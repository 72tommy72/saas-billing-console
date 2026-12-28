// Layout and utility classes follow the supplied Stitch screen.
import type { Subscription } from '../../api/contracts';
import { providerName, useProvider } from '../../components/use-provider';
import { money, cadence, date } from './format';
interface Props {
  subscription: Subscription | null;
  status: string;
  retry: () => void;
  demo: boolean;
  declined: boolean;
  reason: string;
}
export function CheckoutSuccessView(p: Props) {
  const gateway = providerName(useProvider());
  return (
    <div className="bg-background font-body-default text-body-default text-on-surface antialiased">
      <main className="w-full min-h-screen bg-background flex flex-col">
        <div className="flex flex-col w-full items-center justify-center py-12 px-4 selection:bg-secondary-fixed selection:text-on-secondary-fixed">
          <div className="w-full max-w-xl flex flex-col items-center">
            <div className="flex flex-col items-center mb-8 text-center">
              <div className="flex items-center gap-2.5 mb-3">
                <div className="w-9 h-9 rounded-xl bg-primary flex items-center justify-center text-on-primary shadow-sm">
                  <span className="material-symbols-outlined text-[20px]">
                    {'credit_card'}
                  </span>
                </div>
                <span className="font-section-title text-section-title text-on-surface tracking-tight">
                  {'Billing Console'}
                </span>
              </div>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-surface-container text-secondary text-caption-medium">
                <span className="w-1.5 h-1.5 rounded-full bg-primary-container animate-pulse"></span>
                <span>{`${gateway} Checkout`}</span>
                <span className="text-outline">{'/'}</span>
                <span className="text-on-surface font-caption-medium">
                  {'Confirmation'}
                </span>
              </div>
            </div>
            <div className="w-full bg-surface-container-lowest rounded-xl shadow-sm overflow-hidden transition-all duration-300">
              <div
                className="bg-surface-container-low px-6 py-4 flex items-center justify-between transition-all duration-500"
                id="stripe-sync-banner"
              >
                <div className="flex items-center gap-3">
                  <div className="relative flex items-center justify-center">
                    <svg
                      className={`${p.subscription ? '' : 'animate-spin'} h-5 w-5 text-primary`}
                      fill="none"
                      viewBox="0 0 24 24"
                      xmlns="http://www.w3.org/2000/svg"
                    >
                      <circle
                        className="opacity-25"
                        cx="12"
                        cy="12"
                        r="10"
                        stroke="currentColor"
                        strokeWidth="3"
                      ></circle>
                      <path
                        className="opacity-75"
                        d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
                        fill="currentColor"
                      ></path>
                    </svg>
                  </div>
                  <div>
                    <p className="font-body-medium text-body-medium text-on-surface leading-tight">
                      {p.declined
                        ? 'Payment not completed'
                        : p.subscription
                          ? 'Subscription confirmed'
                          : 'Checking subscription…'}
                    </p>
                    <p className="font-caption text-caption text-secondary mt-0.5">
                      {p.status}
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 font-caption-medium text-caption-medium text-primary bg-primary-fixed/50 px-2.5 py-1 rounded-full">
                  <span className="material-symbols-outlined text-[14px]">
                    {'bolt'}
                  </span>
                  <span>
                    {p.declined
                      ? 'Not completed'
                      : p.demo
                        ? 'Local simulator'
                        : `${gateway} sync`}
                  </span>
                </span>
              </div>
              <div className="p-8 sm:p-10 flex flex-col items-center text-center">
                <div className="relative w-16 h-16 rounded-full bg-secondary-fixed/40 flex items-center justify-center mb-6">
                  <div className="w-12 h-12 rounded-full bg-secondary-container flex items-center justify-center text-tertiary">
                    <span
                      className="material-symbols-outlined text-[28px]"
                      style={{ fontVariationSettings: "'FILL' 1" }}
                    >
                      {p.declined
                        ? 'error'
                        : p.subscription
                          ? 'check_circle'
                          : 'hourglass_empty'}
                    </span>
                  </div>
                  <span className="absolute -top-1 -right-1 flex h-4 w-4">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-tertiary opacity-40"></span>
                    <span className="relative inline-flex rounded-full h-4 w-4 bg-tertiary-container"></span>
                  </span>
                </div>
                <h1 className="font-page-title text-page-title text-on-surface mb-2">
                  {p.declined
                    ? 'The payment was not taken'
                    : p.subscription
                      ? `You’re on the ${p.subscription.plan.name} plan`
                      : 'Confirming checkout'}
                </h1>
                <p className="font-body-default text-body-default text-secondary max-w-md mb-8">
                  {p.declined
                    ? `${gateway} declined this payment${p.reason ? ` (${p.reason})` : ''}. Nothing was charged and no plan was activated. You can try again with another card.`
                    : p.subscription
                      ? 'Your workspace subscription is ready.'
                      : 'A return from checkout does not confirm payment. We’ll check for an active subscription.'}
                </p>
                {!!p.subscription && (
                  <div className="w-full bg-surface-container-low rounded-xl p-5 mb-8 text-left space-y-3.5">
                    <div className="flex items-center justify-between">
                      <span className="font-body-dense text-body-dense text-secondary">
                        {'Plan tier'}
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="font-body-medium text-body-medium text-on-surface">
                          {p.subscription?.plan.name}
                        </span>
                        <span className="font-caption-medium text-caption-medium bg-surface-container px-2 py-0.5 rounded text-on-surface-variant">
                          {p.subscription
                            ? cadence(
                                p.subscription.interval ??
                                  p.subscription.plan.interval,
                              )
                            : ''}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="font-body-dense text-body-dense text-secondary">
                        {'Recurring price'}
                      </span>
                      <span className="font-section-title text-section-title text-on-surface">
                        {p.subscription
                          ? money(
                              p.subscription.unitAmount,
                              p.subscription.currency,
                            )
                          : ''}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="font-body-dense text-body-dense text-secondary">
                        {'Lifecycle status'}
                      </span>
                      <span className="h-6 px-2.5 rounded-full inline-flex items-center text-[12px] font-caption-medium leading-none bg-[#DBEAFE] text-[#2563EB]">
                        {p.subscription?.status}
                      </span>
                    </div>
                    {!!p.subscription?.trialEnd && (
                      <div className="flex items-center justify-between">
                        <span className="font-body-dense text-body-dense text-secondary">
                          {'Complimentary trial ends'}
                        </span>
                        <span className="font-body-medium text-body-medium text-on-surface">
                          {date(p.subscription?.trialEnd)}
                        </span>
                      </div>
                    )}
                    <div className="flex items-center justify-between">
                      <span className="font-body-dense text-body-dense text-secondary">
                        {'Current period ends'}
                      </span>
                      <span className="font-body-medium text-body-medium text-on-surface">
                        {date(p.subscription?.currentPeriodEnd)}
                      </span>
                    </div>
                    <div className="pt-3 flex items-center justify-between bg-surface-container/60 -mx-5 -mb-5 px-5 py-3 rounded-b-xl">
                      <div className="flex items-center gap-2 text-secondary">
                        <span className="material-symbols-outlined text-[16px]">
                          {'lock'}
                        </span>
                        <span className="font-caption text-caption text-on-surface-variant">
                          {p.demo
                            ? 'Simulated checkout'
                            : `Processed by ${gateway}`}
                        </span>
                      </div>
                      <span className="font-mono-data text-mono-data text-secondary max-w-[55%] break-all text-right">
                        {p.subscription?.stripeSubscriptionId}
                      </span>
                    </div>
                  </div>
                )}
                {!!p.subscription && (
                  <div className="w-full flex flex-col sm:flex-row gap-3">
                    <a
                      className="h-10 px-4 bg-primary-container hover:bg-primary text-on-primary font-body-medium text-body-medium rounded-lg flex-1 inline-flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer group"
                      href="/overview"
                    >
                      <span>{'Go to dashboard'}</span>
                      <span className="material-symbols-outlined text-[18px] transition-transform group-hover:translate-x-0.5">
                        {'arrow_forward'}
                      </span>
                    </a>
                    <a
                      className="h-10 px-4 bg-surface-container-lowest hover:bg-surface-container text-on-surface font-body-medium text-body-medium rounded-lg inline-flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer"
                      href="/invoices"
                    >
                      <span className="material-symbols-outlined text-[18px] text-secondary">
                        {'receipt_long'}
                      </span>
                      <span>{'View billing'}</span>
                    </a>
                  </div>
                )}{' '}
                {!p.subscription && (
                  <div className="flex gap-3 justify-center pb-6">
                    {!p.declined && (
                      <button
                        className="bg-primary text-on-primary rounded-lg px-4 py-2"
                        onClick={p.retry}
                      >
                        Check again
                      </button>
                    )}
                    <a
                      className={
                        p.declined
                          ? 'bg-primary text-on-primary rounded-lg px-4 py-2 font-body-medium'
                          : 'p-2 text-primary'
                      }
                      href="/plans"
                    >
                      Try again
                    </a>
                    <a className="p-2 text-primary" href="/overview">
                      Go to dashboard
                    </a>
                  </div>
                )}
              </div>
              {!!p.subscription && (
                <div className="px-8 py-3.5 bg-surface-container-high/40 flex items-center justify-between text-secondary">
                  <div className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-[16px] text-primary">
                      {'verified'}
                    </span>
                    <span className="font-caption text-caption text-on-surface-variant">
                      {'Invoice history is available from your dashboard'}
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

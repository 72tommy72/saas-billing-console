// Layout and utility classes follow the supplied Stitch screen.
import type { WorkspaceViewProps } from '../../components/workspace';
import { BillingDialog } from './billing-dialog';
import { providerName, useProvider } from '../../components/use-provider';
import { WorkspaceShell } from '../../components/workspace-shell';
import type { Subscription, Entitlements, Plan } from '../../api/contracts';
import {
  money,
  cadence,
  date,
  period,
  seatSummary,
  featureLabels,
  statusClasses,
  daysUntil,
} from '../billing/format';

interface Props extends WorkspaceViewProps {
  subscription: Subscription;
  entitlements: Entitlements;
  plans: Plan[];
  currentDescription: string | null;
  notice: string;
  busy: boolean;
  resume: () => void;
  portal: () => void;
  choosePlan: (plan: Plan) => void;
  openCancel: () => void;
  closeCancel: () => void;
  cancelOpen: boolean;
  atPeriodEnd: boolean;
  setAtPeriodEnd: (value: boolean) => void;
  confirmCancel: () => void;
}
export function SubscriptionView(p: Props) {
  const provider = useProvider();
  const gateway = providerName(provider);
  const hasPortal = p.demo || provider?.provider !== 'paymob';
  const seats = seatSummary(p.entitlements);
  return (
    <WorkspaceShell {...p} active="subscription">
      <div className="max-w-7xl mx-auto px-space-lg py-space-lg">
        <div className="flex flex-col w-full relative">
          {p.notice && (
            <p role="status" className="rounded-lg p-3 bg-secondary-container">
              {p.notice}
            </p>
          )}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-space-sm mb-space-lg">
            <div>
              <div className="flex items-center gap-space-xs">
                <span className="font-caption text-caption text-secondary uppercase tracking-wider">
                  {'Workspace Management'}
                </span>
                <span className="font-caption text-caption text-outline-variant">
                  {'•'}
                </span>
                <span className="font-mono-data text-mono-data text-secondary">
                  {p.me.company.name}
                </span>
              </div>
              <h1 className="font-page-title text-page-title text-on-surface tracking-tight mt-0.5">
                {'Subscription & Plan'}
              </h1>
            </div>
            <div className="flex items-center gap-space-sm">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface-container-high text-primary font-caption-medium text-caption-medium">
                <span className="w-2 h-2 rounded-full bg-primary animate-pulse"></span>
                {' Auto-proration active '}
              </span>
              <button
                className="inline-flex items-center gap-space-xs px-3.5 py-2 rounded-lg bg-surface-container-lowest text-secondary shadow-sm hover:text-on-surface hover:bg-surface-container-low transition-colors font-body-medium text-body-medium"
                type="button"
                onClick={() => window.location.assign('/invoices')}
              >
                <span className="material-symbols-outlined text-[18px]">
                  {'receipt'}
                </span>
                <span>{'View billing history'}</span>
              </button>
            </div>
          </div>
          {p.subscription.cancelAtPeriodEnd && (
            <div className="relative overflow-hidden rounded-xl bg-surface-container-high p-space-md mb-space-lg shadow-sm">
              <div className="absolute -right-10 -bottom-10 w-44 h-44 rounded-full bg-tertiary-fixed-dim/30 pointer-events-none blur-2xl"></div>
              <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-space-md">
                <div className="flex items-start gap-space-md">
                  <div className="w-10 h-10 rounded-lg bg-surface-container-lowest flex items-center justify-center text-tertiary shadow-sm shrink-0">
                    <span className="material-symbols-outlined text-[24px]">
                      {'event_busy'}
                    </span>
                  </div>
                  <div>
                    <div className="flex items-center gap-space-xs">
                      <span className="font-section-title text-section-title text-on-surface">
                        {'Scheduled Cancellation Pending'}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-error-container text-on-error-container font-caption-medium text-caption-medium">
                        {'Notice'}
                      </span>
                    </div>
                    <p className="font-body-dense text-body-dense text-on-surface-variant mt-0.5">
                      {' Your subscription will be canceled on '}
                      <span className="font-body-medium text-on-surface">
                        {date(p.subscription.currentPeriodEnd)}
                      </span>
                      {
                        ". You'll retain full operational Pro privileges until this cycle completes. "
                      }
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-space-sm shrink-0">
                  <button
                    className="h-10 px-4 rounded-lg bg-primary text-on-primary hover:bg-primary-container font-body-medium text-body-medium shadow-sm transition-all flex items-center gap-1.5 active:scale-[0.99]"
                    type="button"
                    onClick={p.resume}
                    disabled={p.busy}
                  >
                    <span className="material-symbols-outlined text-[18px]">
                      {'undo'}
                    </span>
                    <span>{'Resume subscription'}</span>
                  </button>
                </div>
              </div>
            </div>
          )}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-space-lg mb-space-xl">
            <div className="lg:col-span-8 bg-surface-container-lowest rounded-xl shadow-sm p-space-lg flex flex-col justify-between">
              <div>
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-space-md pb-space-md bg-surface-container-lowest">
                  <div className="flex items-center gap-space-md">
                    <div className="w-12 h-12 rounded-xl bg-primary-fixed flex items-center justify-center text-primary shadow-sm">
                      <span className="material-symbols-outlined text-[28px]">
                        {'workspace_premium'}
                      </span>
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-space-sm">
                        <span className="font-display-title text-display-title text-on-surface">
                          {p.subscription.plan.name}
                        </span>
                        <span
                          className={
                            'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-caption-medium text-caption-medium ' +
                            statusClasses(p.subscription.status)
                          }
                        >
                          {p.subscription.status}
                        </span>
                      </div>
                      <p className="font-body-medium text-body-medium text-secondary mt-0.5">
                        {p.currentDescription ??
                          'Your recurring workspace subscription'}
                      </p>
                    </div>
                  </div>
                  <div className="text-left sm:text-right">
                    <div className="font-display-title text-display-title text-on-surface tabular-nums tracking-tight">
                      {money(
                        p.subscription.unitAmount,
                        p.subscription.currency,
                      )}
                    </div>
                    <div className="font-caption text-caption text-secondary">
                      {cadence(
                        p.subscription.interval ?? p.subscription.plan.interval,
                      )}
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-space-md mt-space-md p-space-md rounded-lg bg-surface-container-low">
                  <div>
                    <div className="font-caption text-caption text-secondary uppercase tracking-wider mb-1 flex items-center gap-1">
                      <span className="material-symbols-outlined text-[14px]">
                        {'calendar_today'}
                      </span>
                      {' Current Period '}
                    </div>
                    <div className="font-body-medium text-body-medium text-on-surface">
                      {period(
                        p.subscription.currentPeriodStart,
                        p.subscription.currentPeriodEnd,
                      )}
                    </div>
                    <div className="font-caption text-caption text-on-surface-variant mt-0.5">
                      {daysUntil(p.subscription.currentPeriodEnd)}
                    </div>
                  </div>
                  <div>
                    <div className="font-caption text-caption text-secondary uppercase tracking-wider mb-1 flex items-center gap-1">
                      <span className="material-symbols-outlined text-[14px]">
                        {'history_edu'}
                      </span>
                      {' Started Date '}
                    </div>
                    <div className="font-body-medium text-body-medium text-on-surface">
                      {date(p.subscription.startedAt)}
                    </div>
                    <div className="font-caption text-caption text-on-surface-variant mt-0.5">
                      {'Subscription start date'}
                    </div>
                  </div>
                  <div>
                    <div className="font-caption text-caption text-secondary uppercase tracking-wider mb-1 flex items-center gap-1">
                      <span className="material-symbols-outlined text-[14px]">
                        {'credit_card'}
                      </span>
                      {' Payment Method '}
                    </div>
                    <div className="flex items-center gap-1.5 font-body-medium text-body-medium text-on-surface">
                      <span className="px-1.5 py-0.5 rounded bg-surface-container-highest text-[10px] font-bold tracking-widest text-primary">
                        {p.demo ? 'Stripe' : gateway}
                      </span>
                      <span>{'Billing portal'}</span>
                    </div>
                    <div className="font-caption text-caption text-secondary mt-0.5">
                      {'Card data is not stored here'}
                    </div>
                  </div>
                </div>
              </div>
              <div className="mt-space-lg pt-space-md bg-surface-container-lowest">
                <div className="flex items-center justify-between mb-2">
                  <span className="font-card-title text-card-title text-on-surface">
                    {'Allocated Seats & Usage'}
                  </span>
                  <span className="font-caption-medium text-caption-medium text-secondary">
                    {seats.usedText}
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-surface-container overflow-hidden">
                  <div
                    className="h-full bg-primary rounded-full"
                    style={{ width: `${seats.percent ?? 0}%` }}
                  ></div>
                </div>
                <div className="flex items-center justify-between mt-2 font-caption text-caption text-on-surface-variant">
                  <span>
                    {seats.percent === null
                      ? 'No configured seat cap'
                      : `${seats.percent}% seat usage`}
                  </span>
                  <span className="text-primary font-caption-medium">
                    {seats.remainingText}
                  </span>
                </div>
              </div>
            </div>
            <div className="lg:col-span-4 bg-surface-container-lowest rounded-xl shadow-sm p-space-lg flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-space-sm">
                  <span className="font-section-title text-section-title text-on-surface">
                    {'Payment Hub'}
                  </span>
                  <span className="material-symbols-outlined text-secondary text-[20px]">
                    {'lock'}
                  </span>
                </div>
                <p className="font-body-dense text-body-dense text-on-surface-variant">
                  {p.demo
                    ? 'The local simulator doesn’t collect or store cards.'
                    : (provider?.note ??
                      'Cards, billing address and tax receipts are managed by your payment provider.')}
                </p>
                <div className="my-space-md p-space-md rounded-lg bg-surface-container-low flex flex-col gap-space-xs">
                  <div className="flex items-center gap-space-xs">
                    <span className="material-symbols-outlined text-primary text-[18px]">
                      {'verified_user'}
                    </span>
                    <span className="font-body-medium text-body-medium text-on-surface">
                      {p.demo ? 'Stripe Billing' : `${gateway} Billing`}
                    </span>
                  </div>
                </div>
              </div>
              <div className="flex flex-col gap-space-xs">
                <a
                  className="h-10 w-full px-4 rounded-lg bg-surface-container-high text-primary hover:bg-surface-container-highest transition-colors font-body-medium text-body-medium flex items-center justify-center gap-space-xs shadow-sm"
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    if (hasPortal) p.portal();
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      p.portal();
                    }
                  }}
                  aria-disabled={p.busy || !hasPortal}
                >
                  <span>
                    {hasPortal ? 'Open billing portal' : 'No Paymob portal'}
                  </span>
                  <span className="material-symbols-outlined text-[16px]">
                    {'open_in_new'}
                  </span>
                </a>
                <span className="font-caption text-caption text-secondary text-center">
                  {hasPortal
                    ? 'Redirects to verified billing session'
                    : 'Cancel or change the plan from this console'}
                </span>
              </div>
            </div>
          </div>
          <div className="mb-space-xl">
            <div className="flex flex-col md:flex-row md:items-baseline justify-between mb-space-md">
              <div>
                <h2 className="font-section-title text-section-title text-on-surface">
                  {'Change plan'}
                </h2>
                <p className="font-body-dense text-body-dense text-on-surface-variant mt-0.5">
                  {hasPortal
                    ? 'Stripe calculates any proration from your current billing period. Review before changing plans.'
                    : 'Paymob takes a fresh payment for the new plan. Proration is not applied, so check the price before changing plans.'}
                </p>
              </div>
              <div className="mt-2 md:mt-0 font-caption-medium text-caption-medium text-secondary">
                {' Currency: '}
                <span className="text-on-surface font-body-medium">
                  {p.subscription.currency?.toUpperCase() ?? '—'}
                </span>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-space-lg items-stretch">
              {p.plans.map((plan, index) =>
                plan.id === p.subscription.plan.id ? (
                  <div
                    className="bg-surface-container-lowest rounded-xl shadow-md p-space-lg flex flex-col justify-between relative ring-2 ring-primary"
                    key={plan.id}
                  >
                    <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                      <span className="px-3 py-1 rounded-full bg-primary text-on-primary font-caption-medium text-caption-medium shadow-sm">
                        {'Current plan'}
                      </span>
                    </div>
                    <div>
                      <div className="flex items-center justify-between mb-space-sm mt-1">
                        <span className="font-card-title text-card-title text-on-surface">
                          {plan.name}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-primary-fixed text-primary font-caption-medium text-caption-medium">
                          {'Plan tier'}
                        </span>
                      </div>
                      <div className="mb-space-md">
                        <span className="font-display-title text-display-title text-on-surface tabular-nums">
                          {money(plan.unitAmount, plan.currency)}
                        </span>
                        <span className="font-caption text-caption text-secondary">
                          {cadence(plan.interval)}
                        </span>
                      </div>
                      <p className="font-body-dense text-body-dense text-on-surface-variant mb-space-md">
                        {plan.description ?? 'Recurring subscription'}
                      </p>
                      <div className="flex flex-col gap-2.5 pt-space-sm bg-surface-container-lowest">
                        {featureLabels(plan.features).map((feature) => (
                          <div
                            className="flex items-center gap-2 font-body-dense text-body-dense text-on-surface"
                            key={feature}
                          >
                            <span className="material-symbols-outlined text-[18px] text-primary">
                              {'check_circle'}
                            </span>
                            <span>{feature}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                    <div className="mt-space-lg pt-space-md bg-surface-container-lowest">
                      <button
                        className="w-full h-10 px-4 rounded-lg bg-surface-container-high text-on-surface-variant opacity-80 cursor-not-allowed font-body-medium text-body-medium"
                        type="button"
                        disabled={p.busy || plan.id === p.subscription.plan.id}
                        aria-label={
                          plan.id === p.subscription.plan.id
                            ? 'Active plan'
                            : `${plan.unitAmount < (p.subscription.unitAmount ?? 0) ? 'Downgrade' : 'Upgrade'} to ${plan.name}`
                        }
                        onClick={() => p.choosePlan(plan)}
                      >
                        {plan.id === p.subscription.plan.id
                          ? 'Active plan'
                          : plan.unitAmount < (p.subscription.unitAmount ?? 0)
                            ? 'Downgrade'
                            : 'Upgrade'}
                      </button>
                    </div>
                  </div>
                ) : index > 1 ? (
                  <div
                    className="bg-surface-container-lowest rounded-xl shadow-sm p-space-lg flex flex-col justify-between hover:shadow-md transition-shadow"
                    key={plan.id}
                  >
                    <div>
                      <div className="flex items-center justify-between mb-space-sm">
                        <span className="font-card-title text-card-title text-on-surface">
                          {plan.name}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-surface-container text-secondary font-caption-medium text-caption-medium">
                          {'Plan tier'}
                        </span>
                      </div>
                      <div className="mb-space-md">
                        <span className="font-display-title text-display-title text-on-surface tabular-nums">
                          {money(plan.unitAmount, plan.currency)}
                        </span>
                        <span className="font-caption text-caption text-secondary">
                          {cadence(plan.interval)}
                        </span>
                      </div>
                      <p className="font-body-dense text-body-dense text-on-surface-variant mb-space-md">
                        {plan.description ?? 'Recurring subscription'}
                      </p>
                      <div className="flex flex-col gap-2.5 pt-space-sm bg-surface-container-lowest">
                        {featureLabels(plan.features).map((feature) => (
                          <div
                            className="flex items-center gap-2 font-body-dense text-body-dense text-on-surface"
                            key={feature}
                          >
                            <span className="material-symbols-outlined text-[18px] text-primary">
                              {'check_circle'}
                            </span>
                            <span>{feature}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                    <div className="mt-space-lg pt-space-md bg-surface-container-lowest">
                      <button
                        className="w-full h-10 px-4 rounded-lg bg-primary text-on-primary hover:bg-primary-container font-body-medium text-body-medium shadow-sm transition-colors"
                        type="button"
                        disabled={p.busy || plan.id === p.subscription.plan.id}
                        aria-label={
                          plan.id === p.subscription.plan.id
                            ? 'Active plan'
                            : `${plan.unitAmount < (p.subscription.unitAmount ?? 0) ? 'Downgrade' : 'Upgrade'} to ${plan.name}`
                        }
                        onClick={() => p.choosePlan(plan)}
                      >
                        {plan.id === p.subscription.plan.id
                          ? 'Active plan'
                          : plan.unitAmount < (p.subscription.unitAmount ?? 0)
                            ? 'Downgrade'
                            : 'Upgrade'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div
                    className="bg-surface-container-lowest rounded-xl shadow-sm p-space-lg flex flex-col justify-between hover:shadow-md transition-shadow"
                    key={plan.id}
                  >
                    <div>
                      <div className="flex items-center justify-between mb-space-sm">
                        <span className="font-card-title text-card-title text-on-surface">
                          {plan.name}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-surface-container text-secondary font-caption-medium text-caption-medium">
                          {'Plan tier'}
                        </span>
                      </div>
                      <div className="mb-space-md">
                        <span className="font-display-title text-display-title text-on-surface tabular-nums">
                          {money(plan.unitAmount, plan.currency)}
                        </span>
                        <span className="font-caption text-caption text-secondary">
                          {cadence(plan.interval)}
                        </span>
                      </div>
                      <p className="font-body-dense text-body-dense text-on-surface-variant mb-space-md">
                        {plan.description ?? 'Recurring subscription'}
                      </p>
                      <div className="flex flex-col gap-2.5 pt-space-sm bg-surface-container-lowest">
                        {featureLabels(plan.features).map((feature) => (
                          <div
                            className="flex items-center gap-2 font-body-dense text-body-dense text-on-surface"
                            key={feature}
                          >
                            <span className="material-symbols-outlined text-[18px] text-primary">
                              {'check_circle'}
                            </span>
                            <span>{feature}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                    <div className="mt-space-lg pt-space-md bg-surface-container-lowest">
                      <button
                        className="w-full h-10 px-4 rounded-lg bg-surface-container-low text-secondary hover:bg-surface-container-high hover:text-on-surface font-body-medium text-body-medium transition-colors"
                        type="button"
                        disabled={p.busy || plan.id === p.subscription.plan.id}
                        aria-label={
                          plan.id === p.subscription.plan.id
                            ? 'Active plan'
                            : `${plan.unitAmount < (p.subscription.unitAmount ?? 0) ? 'Downgrade' : 'Upgrade'} to ${plan.name}`
                        }
                        onClick={() => p.choosePlan(plan)}
                      >
                        {plan.id === p.subscription.plan.id
                          ? 'Active plan'
                          : plan.unitAmount < (p.subscription.unitAmount ?? 0)
                            ? 'Downgrade'
                            : 'Upgrade'}
                      </button>
                    </div>
                  </div>
                ),
              )}
            </div>
          </div>
          <div className="bg-surface-container-lowest rounded-xl shadow-sm p-space-lg bg-surface-container-lowest relative overflow-hidden">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-space-md">
              <div className="flex items-start gap-space-md">
                <div className="w-10 h-10 rounded-lg bg-error-container flex items-center justify-center text-error shrink-0">
                  <span className="material-symbols-outlined text-[24px]">
                    {'gpp_maybe'}
                  </span>
                </div>
                <div>
                  <h3 className="font-section-title text-section-title text-error">
                    {'Danger zone'}
                  </h3>
                  <p className="font-body-dense text-body-dense text-on-surface-variant mt-0.5">
                    {
                      ' Cancel your subscription and scheduled renewals. Paid plan features end when the subscription ends. '
                    }
                  </p>
                </div>
              </div>
              <div className="shrink-0">
                <button
                  className="h-10 px-4 rounded-lg bg-error-container text-error hover:bg-error hover:text-on-error font-body-medium text-body-medium transition-colors shadow-sm"
                  id="open-cancel-modal-btn"
                  type="button"
                  onClick={p.openCancel}
                >
                  {' Cancel subscription '}
                </button>
              </div>
            </div>
          </div>
          {p.cancelOpen && (
            <BillingDialog
              title="Cancel your subscription?"
              subtitle={`${p.me.company.name} (${p.subscription.plan.name})`}
              destructive
              onClose={p.closeCancel}
              actions={
                <>
                  <button
                    type="button"
                    className="w-full sm:w-auto h-10 px-4 rounded-lg bg-surface-container-lowest text-on-surface shadow-sm"
                    onClick={p.closeCancel}
                  >
                    Keep subscription
                  </button>
                  <button
                    type="button"
                    disabled={p.busy}
                    className="w-full sm:w-auto h-10 px-4 rounded-lg bg-error text-on-error font-body-medium shadow-sm"
                    onClick={p.confirmCancel}
                  >
                    Cancel subscription
                  </button>
                </>
              }
            >
              <p className="font-body-dense text-body-dense text-on-surface-variant">
                Choose when you want cancellation to take effect.
              </p>
              <div className="flex flex-col gap-space-sm">
                <label className="relative flex items-start p-space-md rounded-xl bg-surface-container-low cursor-pointer transition-all shadow-sm">
                  <input
                    className="mt-1 w-4 h-4 text-primary accent-primary cursor-pointer shrink-0"
                    name="cancellation_timing"
                    type="radio"
                    checked={p.atPeriodEnd}
                    onChange={() => p.setAtPeriodEnd(true)}
                  />
                  <div className="ml-3 flex flex-col">
                    <span className="font-body-medium text-body-medium text-on-surface">{`At the end of the billing period (${date(p.subscription.currentPeriodEnd)})`}</span>
                    <span className="font-caption text-caption text-secondary mt-0.5">
                      {
                        ' Current plan entitlements continue until your current period finishes. '
                      }
                    </span>
                  </div>
                </label>
                <label className="relative flex items-start p-space-md rounded-xl bg-surface-container-lowest hover:bg-surface-container-low cursor-pointer transition-all">
                  <input
                    className="mt-1 w-4 h-4 text-primary accent-primary cursor-pointer shrink-0"
                    name="cancellation_timing"
                    type="radio"
                    checked={!p.atPeriodEnd}
                    onChange={() => p.setAtPeriodEnd(false)}
                  />
                  <div className="ml-3 flex flex-col">
                    <span className="font-body-medium text-body-medium text-on-surface">
                      {'Immediately, ending paid access now'}
                    </span>
                    <span className="font-caption text-caption text-secondary mt-0.5">
                      {`Access to paid features ends when ${p.demo ? 'Stripe' : gateway} cancels the subscription.`}
                    </span>
                  </div>
                </label>
              </div>
              <p className="p-space-sm rounded-lg bg-surface-container text-secondary font-caption text-caption">
                If you schedule cancellation, you can resume before the current
                period ends.
              </p>
            </BillingDialog>
          )}
        </div>
      </div>
    </WorkspaceShell>
  );
}

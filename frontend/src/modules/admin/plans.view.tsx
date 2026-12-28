// Layout and utility classes follow the supplied Stitch plans catalogue screen.
import { useState } from 'react';
import type { AdminPlan } from '../../api/contracts';
import { BillingDialog } from '../billing/billing-dialog';
import { PlatformShell } from '../../components/platform-shell';
import { RecordCards } from '../../components/record-cards';
import type { WorkspaceViewProps } from '../../components/workspace';
import { cadence, money, adminFeatureLabels } from '../billing/format';

interface Props extends WorkspaceViewProps {
  plans: AdminPlan[];
  notice: string;
  error: string;
  archive: (plan: AdminPlan) => void;
}
export function PlansView(p: Props) {
  const [showArchived, setShowArchived] = useState(true);
  const [target, setTarget] = useState<AdminPlan | null>(null);
  const visible = showArchived
    ? p.plans
    : p.plans.filter((plan) => plan.isActive);
  const active = p.plans.filter((plan) => plan.isActive).length;
  return (
    <PlatformShell {...p} active="plans">
      <div className="max-w-7xl mx-auto px-space-lg py-space-lg flex flex-col gap-space-lg">
        <div className="flex flex-col gap-space-md lg:flex-row lg:items-end lg:justify-between">
          <div>
            <nav className="flex items-center gap-space-xs font-caption text-caption text-on-surface-variant uppercase tracking-wider">
              <span>{'Catalogue'}</span>
              <span className="material-symbols-outlined text-[14px]">
                {'chevron_right'}
              </span>
              <span className="text-primary normal-case tracking-normal">
                {'Tier definitions'}
              </span>
            </nav>
            <h1 className="font-page-title text-page-title text-on-surface mt-space-xs">
              {'Plans catalogue'}
            </h1>
            <p className="font-body-dense text-body-dense text-on-surface-variant">
              {
                'Manage multi-tenant subscription tiers, billing intervals, Stripe product mappings, and entitlement feature flags.'
              }
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-space-sm">
            <label className="flex items-center gap-space-sm px-space-sm py-space-sm rounded-lg bg-surface-container-low font-body-dense text-body-dense text-on-surface">
              <span>{'Show archived'}</span>
              <input
                type="checkbox"
                checked={showArchived}
                onChange={() => setShowArchived((value) => !value)}
                className="w-4 h-4 accent-[#3525cd]"
                aria-label="Show archived plans"
              />
            </label>
            <a
              className="inline-flex items-center gap-space-xs h-10 px-space-md rounded-lg bg-primary text-on-primary font-body-medium text-body-medium"
              href="/admin/plans/new"
            >
              <span className="material-symbols-outlined text-[18px]">
                {'add'}
              </span>
              {'New plan'}
            </a>
          </div>
        </div>
        <div className="rounded-lg bg-secondary-container/40 px-space-md py-space-sm font-body-dense text-body-dense text-on-surface-variant inline-flex items-start gap-space-xs">
          <span className="material-symbols-outlined text-[18px] text-primary">
            {'info'}
          </span>
          {
            'Plans are never deleted. Archived plans stay attached to existing subscriptions but cannot be selected by new tenants.'
          }
        </div>
        {p.notice && (
          <p
            role="status"
            className="rounded-lg bg-emerald-50 text-emerald-800 px-space-md py-space-sm font-body-dense text-body-dense"
          >
            {p.notice}
          </p>
        )}
        {p.error && (
          <p
            role="alert"
            className="rounded-lg bg-error-container text-on-error-container px-space-md py-space-sm font-body-dense text-body-dense"
          >
            {p.error}
          </p>
        )}
        <section className="bg-surface-container-lowest rounded-xl shadow-sm overflow-hidden">
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left font-body-dense text-body-dense">
              <thead>
                <tr className="bg-surface-container-low text-on-surface-variant font-table-header text-table-header uppercase">
                  <th className="py-space-sm px-space-lg">
                    {'Name & description'}
                  </th>
                  <th className="py-space-sm px-space-md">{'Price'}</th>
                  <th className="py-space-sm px-space-md">{'Interval'}</th>
                  <th className="py-space-sm px-space-md">{'Trial'}</th>
                  <th className="py-space-sm px-space-md">
                    {'Features & limits'}
                  </th>
                  <th className="py-space-sm px-space-md">
                    {'Stripe product'}
                  </th>
                  <th className="py-space-sm px-space-md">{'Status'}</th>
                  <th className="py-space-sm px-space-lg text-right">
                    {'Actions'}
                  </th>
                </tr>
              </thead>
              <tbody>
                {visible.map((plan) => (
                  <tr
                    key={plan.id}
                    className="border-t border-surface-container-highest/60 align-top"
                  >
                    <td className="py-space-md px-space-lg">
                      <div className="flex items-center gap-space-xs">
                        <a
                          className="font-body-medium text-on-surface hover:text-primary"
                          href={`/admin/plans/${plan.id}`}
                        >
                          {plan.name}
                        </a>
                        {plan.name === 'Pro' && (
                          <span className="px-space-xs py-0.5 rounded bg-primary-fixed text-on-primary-fixed-variant font-caption text-caption">
                            {'Default tier'}
                          </span>
                        )}
                      </div>
                      <p className="font-caption text-caption text-on-surface-variant">
                        {plan.description ?? 'No description'}
                      </p>
                    </td>
                    <td className="py-space-md px-space-md font-mono-data whitespace-nowrap">
                      {money(plan.unitAmount, plan.currency)}
                    </td>
                    <td className="py-space-md px-space-md">
                      {plan.interval.toLowerCase()}
                    </td>
                    <td className="py-space-md px-space-md">
                      {plan.trialDays ? `${plan.trialDays} days` : '—'}
                    </td>
                    <td className="py-space-md px-space-md">
                      <div className="flex flex-wrap gap-1 max-w-[18rem]">
                        {adminFeatureLabels(plan.features).map((label) => (
                          <span
                            key={label}
                            className="px-space-xs py-0.5 rounded bg-surface-container font-caption text-caption text-on-surface-variant"
                          >
                            {label}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="py-space-md px-space-md font-mono-data text-[12px] text-on-surface-variant">
                      {plan.stripeProductId}
                    </td>
                    <td className="py-space-md px-space-md">
                      <span
                        className={
                          'px-space-sm py-0.5 rounded-full font-caption-medium text-caption-medium ' +
                          (plan.isActive
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-surface-container text-on-surface-variant')
                        }
                      >
                        {plan.isActive ? 'Active' : 'Archived'}
                      </span>
                    </td>
                    <td className="py-space-md px-space-lg text-right whitespace-nowrap">
                      <a
                        className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-secondary hover:bg-surface-container"
                        href={`/admin/plans/${plan.id}`}
                        aria-label={`Edit ${plan.name}`}
                      >
                        <span className="material-symbols-outlined text-[18px]">
                          {'edit'}
                        </span>
                      </a>
                      {plan.isActive && (
                        <button
                          type="button"
                          className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-secondary hover:bg-error-container hover:text-error"
                          aria-label={`Archive ${plan.name}`}
                          onClick={() => setTarget(plan)}
                        >
                          <span className="material-symbols-outlined text-[18px]">
                            {'archive'}
                          </span>
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
                {!visible.length && (
                  <tr>
                    <td
                      colSpan={8}
                      className="p-6 text-center text-on-surface-variant"
                    >
                      {'No plans yet. Create the first one.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <RecordCards
            label="Plans"
            empty="No plans yet. Create the first one."
            rows={visible.map((plan) => ({
              id: plan.id,
              fields: [
                { label: 'Name', value: plan.name },
                {
                  label: 'Price',
                  value: `${money(plan.unitAmount, plan.currency)} ${cadence(plan.interval)}`,
                },
                {
                  label: 'Trial',
                  value: plan.trialDays ? `${plan.trialDays} days` : '—',
                },
                {
                  label: 'Status',
                  value: plan.isActive ? 'Active' : 'Archived',
                },
              ],
              actions: (
                <a
                  className="h-8 px-space-sm rounded-lg bg-surface-container-low font-caption-medium text-caption-medium text-on-surface inline-flex items-center"
                  href={`/admin/plans/${plan.id}`}
                >
                  {'Edit plan'}
                </a>
              ),
            }))}
          />
          <div className="px-space-lg py-space-md border-t border-surface-container-highest/60 flex flex-wrap items-center justify-between gap-space-sm font-caption text-caption text-on-surface-variant">
            <span>
              {`Displaying ${visible.length} plan definitions (${active} active)`}
            </span>
            <span>
              {'Currency shown per plan · prices stored in minor units'}
            </span>
          </div>
        </section>
      </div>
      {target && (
        <BillingDialog
          title={`Archive ${target.name}?`}
          subtitle="Archived plans cannot be chosen by new tenants. Existing subscriptions keep billing on it."
          destructive
          onClose={() => setTarget(null)}
          actions={
            <>
              <button
                type="button"
                className="h-10 px-space-md rounded-lg font-body-medium text-body-medium text-on-surface-variant"
                onClick={() => setTarget(null)}
              >
                {'Cancel'}
              </button>
              <button
                type="button"
                className="h-10 px-space-md rounded-lg bg-error text-on-error font-body-medium text-body-medium"
                onClick={() => {
                  p.archive(target);
                  setTarget(null);
                }}
              >
                {'Archive plan'}
              </button>
            </>
          }
        >
          <p className="font-body-dense text-body-dense text-on-surface-variant">
            {`${target.name} stays on the Stripe product ${target.stripeProductId}; it simply stops appearing in the pricing catalogue.`}
          </p>
        </BillingDialog>
      )}
    </PlatformShell>
  );
}

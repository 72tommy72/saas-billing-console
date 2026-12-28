// Layout and utility classes follow the supplied Stitch companies screen.
import { useState } from 'react';
import type { AdminCompany } from '../../api/contracts';
import { BillingDialog } from '../billing/billing-dialog';
import { PlatformShell } from '../../components/platform-shell';
import { RecordCards } from '../../components/record-cards';
import type { WorkspaceViewProps } from '../../components/workspace';
import { date, statusClasses } from '../billing/format';

interface Props extends WorkspaceViewProps {
  companies: AdminCompany[];
  search: string;
  setSearch: (value: string) => void;
  includeDeactivated: boolean;
  toggleDeactivated: () => void;
  busy: boolean;
  notice: string;
  error: string;
  setActive: (company: AdminCompany, active: boolean) => void;
}
export function CompaniesView(p: Props) {
  const [target, setTarget] = useState<AdminCompany | null>(null);
  return (
    <PlatformShell {...p} active="companies">
      <div className="max-w-7xl mx-auto px-space-lg py-space-lg flex flex-col gap-space-lg">
        <div>
          <nav className="flex items-center gap-space-xs font-caption text-caption text-on-surface-variant uppercase tracking-wider">
            <span>{'Tenant directory'}</span>
            <span className="material-symbols-outlined text-[14px]">
              {'chevron_right'}
            </span>
            <span className="text-primary normal-case tracking-normal">
              {'Live database'}
            </span>
          </nav>
          <h1 className="font-page-title text-page-title text-on-surface mt-space-xs">
            {'Companies'}
          </h1>
          <p className="font-body-dense text-body-dense text-on-surface-variant">
            {
              'Overview of all registered tenant organizations, active user counts, and billing subscriptions.'
            }
          </p>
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
        <div className="bg-surface-container-lowest rounded-xl shadow-sm p-space-md flex flex-col gap-space-sm lg:flex-row lg:items-center lg:justify-between">
          <label className="flex items-center gap-space-xs px-space-sm py-space-sm rounded-lg bg-surface-container-low flex-1">
            <span className="material-symbols-outlined text-secondary text-[18px]">
              {'search'}
            </span>
            <input
              className="bg-transparent outline-none font-body-dense text-body-dense w-full"
              placeholder="Search companies by name or email"
              aria-label="Search companies"
              value={p.search}
              onChange={(event) => p.setSearch(event.target.value)}
            />
          </label>
          <label className="flex items-center gap-space-sm font-body-dense text-body-dense text-on-surface">
            <input
              type="checkbox"
              checked={p.includeDeactivated}
              onChange={p.toggleDeactivated}
              className="w-4 h-4 accent-[#3525cd]"
            />
            {'Show deactivated'}
          </label>
        </div>
        <section className="bg-surface-container-lowest rounded-xl shadow-sm overflow-hidden">
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left font-body-dense text-body-dense">
              <thead>
                <tr className="bg-surface-container-low text-on-surface-variant font-table-header text-table-header uppercase">
                  <th className="py-space-sm px-space-lg">{'Company'}</th>
                  <th className="py-space-sm px-space-md text-right">
                    {'Users'}
                  </th>
                  <th className="py-space-sm px-space-md">{'Plan'}</th>
                  <th className="py-space-sm px-space-md">{'Subscription'}</th>
                  <th className="py-space-sm px-space-md">{'Created'}</th>
                  <th className="py-space-sm px-space-md">{'Tenant status'}</th>
                  <th className="py-space-sm px-space-lg text-right">
                    {'Actions'}
                  </th>
                </tr>
              </thead>
              <tbody>
                {p.companies.map((company) => (
                  <tr
                    key={company.id}
                    className="border-t border-surface-container-highest/60"
                  >
                    <td className="py-space-md px-space-lg">
                      <p className="font-body-medium text-body-medium text-on-surface">
                        {company.name}
                      </p>
                      <p className="font-caption text-caption text-on-surface-variant break-all">
                        {company.email}
                      </p>
                    </td>
                    <td className="py-space-md px-space-md text-right font-mono-data">
                      {company.userCount}
                    </td>
                    <td className="py-space-md px-space-md text-on-surface">
                      {company.currentSubscription?.plan.name ?? '—'}
                    </td>
                    <td className="py-space-md px-space-md">
                      {company.currentSubscription ? (
                        <span
                          className={`inline-flex items-center gap-1 px-space-sm py-0.5 rounded-full font-caption-medium text-caption-medium ${statusClasses(company.currentSubscription.status)}`}
                        >
                          {company.currentSubscription.status}
                        </span>
                      ) : (
                        <span className="text-on-surface-variant">{'—'}</span>
                      )}
                    </td>
                    <td className="py-space-md px-space-md text-on-surface-variant whitespace-nowrap">
                      {date(company.createdAt)}
                    </td>
                    <td className="py-space-md px-space-md">
                      <span
                        className={
                          'inline-flex items-center gap-1.5 font-caption-medium text-caption-medium ' +
                          (company.deletedAt
                            ? 'text-error'
                            : 'text-emerald-700')
                        }
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${company.deletedAt ? 'bg-error' : 'bg-emerald-500'}`}
                        />
                        {company.deletedAt ? 'Deactivated' : 'Active'}
                      </span>
                    </td>
                    <td className="py-space-md px-space-lg text-right">
                      <button
                        type="button"
                        className={
                          'h-8 px-space-sm rounded-lg font-caption-medium text-caption-medium ' +
                          (company.deletedAt
                            ? 'bg-primary text-on-primary'
                            : 'bg-error-container text-on-error-container')
                        }
                        onClick={() => setTarget(company)}
                      >
                        {company.deletedAt ? 'Reactivate' : 'Deactivate'}
                      </button>
                    </td>
                  </tr>
                ))}
                {!p.companies.length && (
                  <tr>
                    <td
                      colSpan={7}
                      className="p-6 text-center text-on-surface-variant"
                    >
                      {'No companies match this search.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <RecordCards
            label="Companies"
            empty="No companies match this search."
            rows={p.companies.map((company) => ({
              id: company.id,
              fields: [
                { label: 'Company', value: company.name },
                {
                  label: 'Billing email',
                  value: company.email,
                  multiline: true,
                },
                { label: 'Users', value: company.userCount },
                {
                  label: 'Plan',
                  value: company.currentSubscription?.plan.name ?? '—',
                },
                {
                  label: 'Subscription',
                  value: company.currentSubscription?.status ?? '—',
                },
                {
                  label: 'Tenant status',
                  value: company.deletedAt ? 'Deactivated' : 'Active',
                },
              ],
              actions: (
                <button
                  type="button"
                  className="h-8 px-space-sm rounded-lg bg-surface-container-low font-caption-medium text-caption-medium text-on-surface"
                  onClick={() => setTarget(company)}
                >
                  {company.deletedAt ? 'Reactivate' : 'Deactivate'}
                </button>
              ),
            }))}
          />
        </section>
      </div>
      {target && (
        <BillingDialog
          title={`${target.deletedAt ? 'Reactivate' : 'Deactivate'} ${target.name}?`}
          subtitle={
            target.deletedAt
              ? 'Users can sign in again and the workspace returns to normal.'
              : 'All users are signed out immediately and cannot sign in. Billing history is kept; Stripe subscriptions are not canceled automatically.'
          }
          destructive={!target.deletedAt}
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
                className={
                  'h-10 px-space-md rounded-lg font-body-medium text-body-medium text-on-primary ' +
                  (target.deletedAt ? 'bg-primary' : 'bg-error')
                }
                onClick={() => {
                  p.setActive(target, Boolean(target.deletedAt));
                  setTarget(null);
                }}
              >
                {target.deletedAt ? 'Reactivate company' : 'Deactivate company'}
              </button>
            </>
          }
        >
          <div className="rounded-lg bg-surface-container-low px-space-md py-space-sm flex flex-col gap-space-xs">
            <span className="font-caption text-caption text-on-surface-variant">
              {`Tenant ID: ${target.id}`}
            </span>
            <span className="font-body-dense text-body-dense text-on-surface">
              {`${target.userCount} ${target.userCount === 1 ? 'seat' : 'seats'} ${
                target.deletedAt
                  ? 'return to service'
                  : 'will be suspended across platform consoles'
              }.`}
            </span>
          </div>
        </BillingDialog>
      )}
    </PlatformShell>
  );
}

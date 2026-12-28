// Layout and utility classes follow the supplied Stitch company settings screen.
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import type { CompanyProfile } from '../../api/contracts';
import { WorkspaceShell } from '../../components/workspace-shell';
import type { WorkspaceViewProps } from '../../components/workspace';
import {
  hasPortal,
  providerMode,
  providerName,
  useProvider,
} from '../../components/use-provider';
import { date } from '../billing/format';

interface Props extends WorkspaceViewProps {
  company: CompanyProfile;
  planName: string | null;
  notice: string;
  error: string;
  saving: boolean;
  save: (input: {
    name?: string;
    email?: string;
    phone?: string | null;
    address?: string | null;
  }) => void;
  openPortal: () => void;
}
export function SettingsView(p: Props) {
  const provider = useProvider();
  const gateway = providerName(provider);
  const portal = hasPortal(provider);
  const [name, setName] = useState(p.company.name);
  const [email, setEmail] = useState(p.company.email);
  const [phone, setPhone] = useState(p.company.phone ?? '');
  const [address, setAddress] = useState(p.company.address ?? '');
  useEffect(() => {
    setName(p.company.name);
    setEmail(p.company.email);
    setPhone(p.company.phone ?? '');
    setAddress(p.company.address ?? '');
  }, [p.company]);
  const dirty =
    name !== p.company.name ||
    email !== p.company.email ||
    phone !== (p.company.phone ?? '') ||
    address !== (p.company.address ?? '');
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    p.save({
      name: name.trim(),
      email: email.trim(),
      phone: phone.trim() ? phone.trim() : null,
      address: address.trim() ? address.trim() : null,
    });
  }
  const tab = (label: string, active: boolean, href?: string, note?: string) =>
    href ? (
      <a
        key={label}
        href={href}
        className={
          'px-space-sm py-1.5 rounded-lg font-body-medium text-body-medium ' +
          (active
            ? 'bg-surface-container-lowest text-primary shadow-sm'
            : 'text-on-surface-variant hover:text-on-surface')
        }
      >
        {label}
      </a>
    ) : (
      <span
        key={label}
        title={note}
        aria-disabled="true"
        className="px-space-sm py-1.5 rounded-lg font-body-medium text-body-medium text-on-surface-variant/50 cursor-not-allowed"
      >
        {label}
      </span>
    );
  return (
    <WorkspaceShell {...p} active="settings">
      <div className="max-w-7xl mx-auto px-space-lg py-space-lg flex flex-col gap-space-lg">
        <div>
          <nav className="flex items-center gap-space-xs font-caption text-caption text-on-surface-variant uppercase tracking-wider">
            <span>{'Console'}</span>
            <span className="material-symbols-outlined text-[14px]">
              {'chevron_right'}
            </span>
            <span>{'Organization'}</span>
            <span className="material-symbols-outlined text-[14px]">
              {'chevron_right'}
            </span>
            <span className="text-primary normal-case tracking-normal">
              {'Config'}
            </span>
          </nav>
          <h1 className="font-page-title text-page-title text-on-surface mt-space-xs">
            {'Settings'}
          </h1>
        </div>
        <div
          className="inline-flex items-center gap-space-xs p-1 rounded-xl bg-surface-container-low w-fit overflow-x-auto max-w-full"
          role="tablist"
          aria-label="Settings sections"
        >
          {tab('Company profile', true)}
          {tab('Account security', false, '/settings/security')}
          {tab('Billing', false, '/subscription')}
          {tab(
            'Notifications',
            false,
            undefined,
            'The API does not expose notification preferences yet',
          )}
          {tab('Security & API', false, '/settings/security')}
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
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-space-lg items-start">
          <form
            onSubmit={submit}
            className="xl:col-span-2 bg-surface-container-lowest rounded-xl shadow-sm p-space-lg flex flex-col gap-space-md"
          >
            <div className="flex items-start justify-between gap-space-sm">
              <div>
                <h2 className="font-section-title text-section-title text-on-surface">
                  {'Company profile'}
                </h2>
                <p className="font-body-dense text-body-dense text-on-surface-variant">
                  {
                    'Update your public business details, legal identity, and billing receipt recipients.'
                  }
                </p>
              </div>
              <span className="w-9 h-9 rounded-lg bg-secondary-container text-primary flex items-center justify-center">
                <span className="material-symbols-outlined text-[20px]">
                  {'domain'}
                </span>
              </span>
            </div>
            <label className="flex flex-col gap-space-xs">
              <span className="font-label-default text-label-default text-on-surface">
                {'Company name'}
              </span>
              <input
                required
                minLength={2}
                maxLength={100}
                className="h-10 px-space-sm rounded-lg bg-surface-container-low border border-surface-container-highest font-body-dense text-body-dense outline-none focus:border-primary"
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </label>
            <label className="flex flex-col gap-space-xs">
              <span className="flex items-center justify-between">
                <span className="font-label-default text-label-default text-on-surface">
                  {'Billing email'}
                </span>
                <span className="font-caption text-caption text-primary">
                  {'Receipts and dunning alerts'}
                </span>
              </span>
              <input
                required
                type="email"
                className="h-10 px-space-sm rounded-lg bg-surface-container-low border border-surface-container-highest font-body-dense text-body-dense outline-none focus:border-primary"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
              <span className="font-caption text-caption text-on-surface-variant">
                {
                  'Invoices, payment receipts, and automated dunning alerts are sent here.'
                }
              </span>
            </label>
            <label className="flex flex-col gap-space-xs">
              <span className="flex items-center justify-between">
                <span className="font-label-default text-label-default text-on-surface">
                  {'Phone'}
                </span>
                <span className="font-caption text-caption text-on-surface-variant">
                  {'Optional'}
                </span>
              </span>
              <input
                className="h-10 px-space-sm rounded-lg bg-surface-container-low border border-surface-container-highest font-body-dense text-body-dense outline-none focus:border-primary"
                placeholder="+1 (555) 019-2834"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
              />
            </label>
            <label className="flex flex-col gap-space-xs">
              <span className="flex items-center justify-between">
                <span className="font-label-default text-label-default text-on-surface">
                  {'Business address'}
                </span>
                <span className="font-caption text-caption text-on-surface-variant">
                  {'Multi-line'}
                </span>
              </span>
              <textarea
                rows={3}
                maxLength={500}
                className="px-space-sm py-space-sm rounded-lg bg-surface-container-low border border-surface-container-highest font-body-dense text-body-dense outline-none focus:border-primary"
                value={address}
                onChange={(event) => setAddress(event.target.value)}
              />
            </label>
            <div className="flex flex-col gap-space-sm sm:flex-row sm:items-center sm:justify-between border-t border-surface-container-highest/60 pt-space-md">
              <p className="font-caption text-caption text-on-surface-variant inline-flex items-center gap-space-xs">
                <span className="material-symbols-outlined text-[16px]">
                  {'verified_user'}
                </span>
                {'Saved changes are recorded in the audit log.'}
              </p>
              <div className="flex items-center gap-space-sm">
                <button
                  type="button"
                  className="h-10 px-space-md rounded-lg font-body-medium text-body-medium text-on-surface-variant hover:bg-surface-container transition-colors disabled:opacity-50"
                  disabled={!dirty || p.saving}
                  onClick={() => {
                    setName(p.company.name);
                    setEmail(p.company.email);
                    setPhone(p.company.phone ?? '');
                    setAddress(p.company.address ?? '');
                  }}
                >
                  {'Discard'}
                </button>
                <button
                  type="submit"
                  disabled={!dirty || p.saving}
                  className="h-10 px-space-lg rounded-lg bg-primary text-on-primary font-body-medium text-body-medium disabled:opacity-50"
                >
                  {p.saving ? 'Saving…' : 'Save changes'}
                </button>
              </div>
            </div>
          </form>
          <div className="flex flex-col gap-space-lg">
            <section className="bg-surface-container-lowest rounded-xl shadow-sm p-space-lg flex flex-col gap-space-md">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-caption text-caption text-on-surface-variant uppercase tracking-wider">
                    {'External gateway'}
                  </p>
                  <h2 className="font-section-title text-section-title text-on-surface">
                    {'Billing infrastructure'}
                  </h2>
                </div>
                <span className="w-9 h-9 rounded-lg bg-surface-container-low text-secondary flex items-center justify-center">
                  <span className="material-symbols-outlined text-[20px]">
                    {'credit_card'}
                  </span>
                </span>
              </div>
              <div className="rounded-lg bg-surface-container-low px-space-md py-space-sm flex items-center justify-between">
                <span className="font-body-medium text-body-medium text-on-surface inline-flex items-center gap-space-xs">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  {p.company.hasBillingAccount
                    ? `Connected to ${gateway}`
                    : `${gateway} is not connected yet`}
                </span>
                <span className="px-space-sm py-0.5 rounded-full bg-surface-container-lowest font-caption-medium text-caption-medium text-on-surface-variant">
                  {providerMode(provider, p.demo)}
                </span>
              </div>
              <p className="font-body-dense text-body-dense text-on-surface-variant">
                {portal
                  ? 'Payment methods, bank debit mandates, invoice templates and automated tax are managed inside the Stripe billing portal.'
                  : `Paymob takes the card on its own hosted page and has no customer portal. Card details, refunds and settlements are managed in the Paymob dashboard; this console records the verified callback.`}
              </p>
              {portal ? (
                <button
                  type="button"
                  className="h-10 rounded-lg bg-surface-container-low font-body-medium text-body-medium text-on-surface hover:bg-surface-container transition-colors"
                  onClick={p.openPortal}
                >
                  {'Open billing portal'}
                </button>
              ) : (
                <p className="font-caption text-caption text-on-surface-variant">
                  {'No Paymob portal: change or cancel the plan from the subscription screen.'}
                </p>
              )}
            </section>
            <section className="bg-surface-container-lowest rounded-xl shadow-sm p-space-lg flex flex-col gap-space-sm">
              <h2 className="font-section-title text-section-title text-on-surface">
                {'Workspace metadata'}
              </h2>
              <dl className="flex flex-col gap-space-sm font-body-dense text-body-dense">
                <div className="rounded-lg bg-surface-container-low px-space-sm py-space-sm">
                  <dt className="font-caption text-caption text-on-surface-variant uppercase tracking-wider">
                    {'Company id'}
                  </dt>
                  <dd className="font-mono-data text-[12px] break-all text-on-surface">
                    {p.company.id}
                  </dd>
                </div>
                <div className="rounded-lg bg-surface-container-low px-space-sm py-space-sm">
                  <dt className="font-caption text-caption text-on-surface-variant uppercase tracking-wider">
                    {'Member since'}
                  </dt>
                  <dd className="text-on-surface">
                    {date(p.company.createdAt)}
                  </dd>
                </div>
                <div className="rounded-lg bg-surface-container-low px-space-sm py-space-sm">
                  <dt className="font-caption text-caption text-on-surface-variant uppercase tracking-wider">
                    {'Current plan'}
                  </dt>
                  <dd className="text-on-surface">{p.planName ?? 'No plan'}</dd>
                </div>
              </dl>
            </section>
          </div>
        </div>
      </div>
    </WorkspaceShell>
  );
}

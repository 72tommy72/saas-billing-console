// Layout and utility classes follow the supplied Stitch plan editor screen.
import { useEffect, useState } from 'react';
import type {
  AdminPlan,
  Features,
  Interval,
  PlanInput,
} from '../../api/contracts';
import { PlatformShell } from '../../components/platform-shell';
import type { WorkspaceViewProps } from '../../components/workspace';
import { featureLabels, money } from '../billing/format';

interface Props extends WorkspaceViewProps {
  plan: AdminPlan | null;
  notice: string;
  error: string;
  save: (input: Partial<PlanInput>) => void;
}
type FeatureRow = {
  key: string;
  type: 'boolean' | 'number' | 'text';
  value: string;
};
const intervals: Interval[] = ['DAY', 'WEEK', 'MONTH', 'YEAR'];
function toRows(features: Features | undefined): FeatureRow[] {
  return Object.entries(features ?? {}).map(([key, value]) => ({
    key,
    type:
      typeof value === 'boolean'
        ? 'boolean'
        : typeof value === 'number'
          ? 'number'
          : 'text',
    value: String(value),
  }));
}
function toFeatures(rows: FeatureRow[]): Features {
  const features: Features = {};
  for (const row of rows) {
    const key = row.key.trim();
    if (!key) continue;
    if (row.type === 'boolean') features[key] = row.value === 'true';
    else if (row.type === 'number') features[key] = Number(row.value || 0);
    else features[key] = row.value;
  }
  return features;
}
export function PlanEditorView(p: Props) {
  const [name, setName] = useState(p.plan?.name ?? '');
  const [description, setDescription] = useState(p.plan?.description ?? '');
  const [isActive, setIsActive] = useState(p.plan?.isActive ?? true);
  const [amount, setAmount] = useState(
    p.plan ? String(p.plan.unitAmount / 100) : '29.00',
  );
  const [currency, setCurrency] = useState(p.plan?.currency ?? 'usd');
  const [interval, setInterval] = useState<Interval>(
    p.plan?.interval ?? 'MONTH',
  );
  const [trial, setTrial] = useState(
    p.plan?.trialDays ? String(p.plan.trialDays) : '',
  );
  const [rows, setRows] = useState<FeatureRow[]>(toRows(p.plan?.features));
  useEffect(() => {
    setRows(toRows(p.plan?.features));
  }, [p.plan]);
  const minor = Math.round(Number(amount || 0) * 100);
  const features = toFeatures(rows);
  const dirty = p.plan
    ? name !== p.plan.name ||
      description !== (p.plan.description ?? '') ||
      isActive !== p.plan.isActive ||
      minor !== p.plan.unitAmount ||
      currency !== p.plan.currency ||
      interval !== p.plan.interval ||
      (trial ? Number(trial) : null) !== p.plan.trialDays ||
      JSON.stringify(features) !== JSON.stringify(p.plan.features)
    : true;
  const update = (index: number, patch: Partial<FeatureRow>) =>
    setRows((current) =>
      current.map((row, position) =>
        position === index ? { ...row, ...patch } : row,
      ),
    );
  return (
    <PlatformShell {...p} active="plans">
      <div className="max-w-7xl mx-auto px-space-lg py-space-lg flex flex-col gap-space-lg">
        <div className="flex flex-col gap-space-md lg:flex-row lg:items-end lg:justify-between">
          <div>
            <nav className="flex items-center gap-space-xs font-caption text-caption text-on-surface-variant uppercase tracking-wider">
              <a className="hover:text-primary" href="/admin/plans">
                {'Plans'}
              </a>
              <span className="material-symbols-outlined text-[14px]">
                {'chevron_right'}
              </span>
              <span className="text-primary normal-case tracking-normal">
                {p.plan ? `Edit ${p.plan.name}` : 'New plan'}
              </span>
            </nav>
            <h1 className="font-page-title text-page-title text-on-surface mt-space-xs">
              {'Plan editor'}
            </h1>
            <p className="font-body-dense text-body-dense text-on-surface-variant">
              {
                'Configure plan metadata, pricing tiers, billing intervals, and feature entitlement key/values.'
              }
            </p>
          </div>
          <div className="flex items-center gap-space-sm">
            {p.plan && (
              <span className="font-caption text-caption text-on-surface-variant">
                {`Tier ID: ${p.plan.id}`}
              </span>
            )}
            <button
              type="button"
              disabled={!dirty}
              className="h-10 px-space-lg rounded-lg bg-primary text-on-primary font-body-medium text-body-medium disabled:opacity-50"
              onClick={() =>
                p.save({
                  name: name.trim(),
                  description: description.trim() ? description.trim() : null,
                  unitAmount: minor,
                  currency,
                  interval,
                  trialDays: trial ? Number(trial) : null,
                  features,
                  isActive,
                })
              }
            >
              {'Save plan'}
            </button>
          </div>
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
          <div className="xl:col-span-2 bg-surface-container-lowest rounded-xl shadow-sm p-space-lg flex flex-col gap-space-lg">
            <section className="flex flex-col gap-space-sm">
              <h2 className="font-section-title text-section-title text-on-surface inline-flex items-center gap-space-xs">
                <span className="w-1 h-4 rounded bg-primary" />
                {'Basic plan details'}
              </h2>
              <label className="flex flex-col gap-space-xs">
                <span className="font-caption text-caption text-on-surface-variant">
                  {'Plan name'}
                </span>
                <input
                  className="h-10 px-space-sm rounded-lg bg-surface-container-low border border-surface-container-highest font-body-dense text-body-dense outline-none focus:border-primary"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                />
                <span className="font-caption text-caption text-on-surface-variant">
                  {
                    'Displayed to end-users on hosted checkout pages and receipt emails.'
                  }
                </span>
              </label>
              <label className="flex flex-col gap-space-xs">
                <span className="font-caption text-caption text-on-surface-variant">
                  {'Description'}
                </span>
                <textarea
                  rows={2}
                  maxLength={500}
                  className="px-space-sm py-space-sm rounded-lg bg-surface-container-low border border-surface-container-highest font-body-dense text-body-dense outline-none focus:border-primary"
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                />
              </label>
              <label className="flex items-center justify-between rounded-lg bg-surface-container-low px-space-md py-space-sm">
                <span>
                  <span className="block font-body-medium text-body-medium text-on-surface">
                    {'Plan availability'}
                  </span>
                  <span className="block font-caption text-caption text-on-surface-variant">
                    {
                      'Active plans can be chosen by new customers and self-serve upgrades.'
                    }
                  </span>
                </span>
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={() => setIsActive((value) => !value)}
                  className="w-4 h-4 accent-[#3525cd]"
                  aria-label="Plan is active"
                />
              </label>
            </section>
            <section className="flex flex-col gap-space-sm">
              <h2 className="font-section-title text-section-title text-on-surface inline-flex items-center gap-space-xs">
                <span className="w-1 h-4 rounded bg-primary" />
                {'Pricing & intervals'}
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-space-sm">
                <label className="flex flex-col gap-space-xs">
                  <span className="font-caption text-caption text-on-surface-variant">
                    {'Base recurring price'}
                  </span>
                  <span className="flex items-center gap-space-xs">
                    <input
                      className="h-10 w-20 px-space-sm rounded-lg bg-surface-container-low border border-surface-container-highest font-mono-data text-body-dense uppercase outline-none focus:border-primary"
                      value={currency}
                      maxLength={3}
                      onChange={(event) =>
                        setCurrency(event.target.value.toLowerCase())
                      }
                      aria-label="Currency"
                    />
                    <input
                      className="h-10 flex-1 px-space-sm rounded-lg bg-surface-container-low border border-surface-container-highest font-mono-data text-body-dense outline-none focus:border-primary"
                      inputMode="decimal"
                      value={amount}
                      onChange={(event) => setAmount(event.target.value)}
                      aria-label="Price"
                    />
                  </span>
                  <span className="font-caption text-caption text-on-surface-variant">
                    {`Stored in cents (${minor} minor units) in the database & Stripe.`}
                  </span>
                </label>
                <label className="flex flex-col gap-space-xs">
                  <span className="font-caption text-caption text-on-surface-variant">
                    {'Free trial period'}
                  </span>
                  <input
                    className="h-10 px-space-sm rounded-lg bg-surface-container-low border border-surface-container-highest font-mono-data text-body-dense outline-none focus:border-primary"
                    inputMode="numeric"
                    placeholder="0"
                    value={trial}
                    onChange={(event) => setTrial(event.target.value)}
                    aria-label="Trial days"
                  />
                  <span className="font-caption text-caption text-on-surface-variant">
                    {'Enter 0 for no free trial period.'}
                  </span>
                </label>
              </div>
              <div className="flex flex-col gap-space-xs">
                <span className="font-caption text-caption text-on-surface-variant">
                  {'Billing frequency'}
                </span>
                <div
                  className="grid grid-cols-4 gap-space-xs"
                  role="group"
                  aria-label="Billing frequency"
                >
                  {intervals.map((value) => (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={interval === value}
                      className={
                        'h-9 rounded-lg font-body-medium text-body-medium capitalize ' +
                        (interval === value
                          ? 'bg-primary text-on-primary'
                          : 'bg-surface-container-low text-on-surface-variant hover:bg-surface-container')
                      }
                      onClick={() => setInterval(value)}
                    >
                      {value.toLowerCase()}
                    </button>
                  ))}
                </div>
              </div>
              {p.plan && minor !== p.plan.unitAmount && (
                <div className="rounded-lg bg-amber-50 text-amber-800 px-space-md py-space-sm font-caption text-caption inline-flex items-start gap-space-xs">
                  <span className="material-symbols-outlined text-[16px]">
                    {'warning'}
                  </span>
                  {
                    'Changing the price creates a new Stripe price. Existing subscribers keep their current price; new customers pay the new one.'
                  }
                </div>
              )}
            </section>
            <section className="flex flex-col gap-space-sm">
              <h2 className="font-section-title text-section-title text-on-surface inline-flex items-center gap-space-xs">
                <span className="w-1 h-4 rounded bg-primary" />
                {'Features & limits (entitlements)'}
              </h2>
              <p className="font-caption text-caption text-on-surface-variant">
                {
                  'Tenant feature flags and runtime quota restrictions, read by the client SDK. Keys use letters, numbers and underscores.'
                }
              </p>
              <div className="flex flex-col gap-space-xs">
                {rows.map((row, index) => (
                  <div
                    key={index}
                    className="grid grid-cols-12 gap-space-xs items-center"
                  >
                    <input
                      className="col-span-5 h-9 px-space-sm rounded-lg bg-surface-container-low border border-surface-container-highest font-mono-data text-[12px] outline-none focus:border-primary"
                      value={row.key}
                      onChange={(event) =>
                        update(index, { key: event.target.value })
                      }
                      aria-label={`Feature key ${index + 1}`}
                    />
                    <select
                      className="col-span-3 h-9 px-space-sm rounded-lg bg-surface-container-low border border-surface-container-highest font-body-dense text-body-dense"
                      value={row.type}
                      onChange={(event) =>
                        update(index, {
                          type: event.target.value as FeatureRow['type'],
                          value:
                            event.target.value === 'boolean'
                              ? 'true'
                              : row.value,
                        })
                      }
                      aria-label={`Feature type ${index + 1}`}
                    >
                      <option value="boolean">{'On/off'}</option>
                      <option value="number">{'Number'}</option>
                      <option value="text">{'Text'}</option>
                    </select>
                    {row.type === 'boolean' ? (
                      <label className="col-span-3 flex items-center gap-space-xs font-caption text-caption text-on-surface">
                        <input
                          type="checkbox"
                          checked={row.value === 'true'}
                          onChange={(event) =>
                            update(index, {
                              value: event.target.checked ? 'true' : 'false',
                            })
                          }
                        />
                        {row.value === 'true' ? 'enabled' : 'disabled'}
                      </label>
                    ) : (
                      <input
                        className="col-span-3 h-9 px-space-sm rounded-lg bg-surface-container-low border border-surface-container-highest font-mono-data text-[12px] outline-none focus:border-primary"
                        value={row.value}
                        onChange={(event) =>
                          update(index, { value: event.target.value })
                        }
                        aria-label={`Feature value ${index + 1}`}
                      />
                    )}
                    <button
                      type="button"
                      className="col-span-1 h-9 rounded-lg text-secondary hover:bg-error-container hover:text-error"
                      aria-label={`Remove feature ${row.key || index + 1}`}
                      onClick={() =>
                        setRows((current) =>
                          current.filter((_, position) => position !== index),
                        )
                      }
                    >
                      <span className="material-symbols-outlined text-[18px]">
                        {'delete'}
                      </span>
                    </button>
                  </div>
                ))}
              </div>
              <button
                type="button"
                className="w-fit font-body-medium text-body-medium text-primary hover:underline"
                onClick={() =>
                  setRows((current) => [
                    ...current,
                    { key: '', type: 'boolean', value: 'true' },
                  ])
                }
              >
                {'+ Add feature'}
              </button>
            </section>
          </div>
          <div className="flex flex-col gap-space-lg">
            <section className="bg-surface-container-lowest rounded-xl shadow-sm p-space-lg flex flex-col gap-space-sm">
              <div className="flex items-center justify-between">
                <h2 className="font-section-title text-section-title text-on-surface">
                  {'Live public pricing card'}
                </h2>
                <span className="px-space-sm py-0.5 rounded-full bg-secondary-container font-caption-medium text-caption-medium text-primary">
                  {'Preview'}
                </span>
              </div>
              <div className="rounded-xl border border-surface-container-highest p-space-md flex flex-col gap-space-sm">
                <div className="flex items-center justify-between">
                  <span className="px-space-sm py-0.5 rounded-full bg-primary text-on-primary font-caption-medium text-caption-medium">
                    {'Most popular'}
                  </span>
                  {trial && (
                    <span className="font-caption text-caption text-on-surface-variant">
                      {`${trial}-day free trial`}
                    </span>
                  )}
                </div>
                <p className="font-section-title text-section-title text-on-surface">
                  {name || 'Plan name'}
                </p>
                <p className="font-caption text-caption text-on-surface-variant">
                  {description || 'Plan description'}
                </p>
                <p className="font-page-title text-page-title text-on-surface font-mono-data">
                  {money(minor, currency)}
                  <span className="font-caption text-caption text-on-surface-variant">
                    {` / ${interval.toLowerCase()}`}
                  </span>
                </p>
                <ul className="flex flex-col gap-1 font-caption text-caption text-on-surface-variant">
                  {featureLabels(features).map((label) => (
                    <li key={label} className="inline-flex items-center gap-1">
                      <span className="material-symbols-outlined text-[14px] text-primary">
                        {'check'}
                      </span>
                      {label}
                    </li>
                  ))}
                </ul>
                <span className="h-9 rounded-lg bg-primary text-on-primary font-body-medium text-body-medium inline-flex items-center justify-center">
                  {trial ? `Start ${trial}-day trial` : 'Choose plan'}
                </span>
              </div>
            </section>
            <section className="bg-surface-container-lowest rounded-xl shadow-sm p-space-lg flex flex-col gap-space-xs">
              <h2 className="font-section-title text-section-title text-on-surface">
                {'Stripe mapping'}
              </h2>
              <p className="font-caption text-caption text-on-surface-variant">
                {
                  'Product and price ids are created by the API; they are not editable here.'
                }
              </p>
              <code className="font-mono-data text-[12px] break-all text-on-surface">
                {p.plan?.stripeProductId ?? 'Created on save'}
              </code>
              <code className="font-mono-data text-[12px] break-all text-on-surface-variant">
                {p.plan?.stripePriceId ?? '—'}
              </code>
            </section>
          </div>
        </div>
      </div>
    </PlatformShell>
  );
}

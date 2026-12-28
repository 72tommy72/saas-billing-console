import type { Entitlements, Features, Interval } from '../../api/contracts';
export function money(value?: number | null, currency?: string | null) {
  if (value == null || !currency) return '—';
  const code = currency.toUpperCase();
  const format = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: code,
  });
  // Stripe represents ISK and UGX in two-decimal units for API compatibility.
  const digits = ['ISK', 'UGX'].includes(code)
    ? 2
    : (format.resolvedOptions().maximumFractionDigits ?? 2);
  return format.format(value / 10 ** digits);
}
export function cadence(value: Interval) {
  return `/ ${{ DAY: 'day', WEEK: 'week', MONTH: 'month', YEAR: 'year' }[value]}`;
}
const day = new Intl.DateTimeFormat('en-US', {
  dateStyle: 'medium',
  timeZone: 'UTC',
});
export function date(value?: string | null) {
  return value ? day.format(new Date(value)) : '—';
}
export function period(first?: string | null, last?: string | null) {
  return first && last ? `${date(first)} – ${date(last)}` : '—';
}
export function daysUntil(value?: string | null) {
  if (!value) return 'No scheduled date';
  const days = Math.ceil((Date.parse(value) - Date.now()) / 86_400_000);
  return days > 0
    ? `${days} day${days === 1 ? '' : 's'} remaining`
    : 'Period end reached';
}
export function statusClasses(value?: string | null) {
  if (['ACTIVE', 'TRIALING', 'PAID', 'SUCCEEDED'].includes(value ?? ''))
    return 'bg-emerald-50 text-emerald-700';
  if (
    ['PAST_DUE', 'OPEN', 'PARTIALLY_REFUNDED', 'PENDING'].includes(value ?? '')
  )
    return 'bg-amber-50 text-amber-700';
  if (['UNPAID', 'FAILED', 'VOID', 'UNCOLLECTIBLE'].includes(value ?? ''))
    return 'bg-red-50 text-red-700';
  return 'bg-surface-container-high text-secondary';
}
export function featureLabels(features: Features) {
  return Object.entries(features).flatMap(([key, value]) => {
    if (!value || (typeof value === 'number' && value < 0)) return [];
    if (key === 'maxUsers' && typeof value === 'number')
      return [`Up to ${value} team members`];
    const label = key
      .replace(/([A-Z])/g, ' $1')
      .toLowerCase()
      .replace(/^./, (m) => m.toUpperCase());
    return [typeof value === 'boolean' ? label : `${label}: ${value}`];
  });
}
/** Operator-facing labels: a disabled flag is shown, not dropped. */
export function adminFeatureLabels(features: Features) {
  return Object.entries(features).flatMap(([key, value]) => {
    const label = key
      .replace(/([A-Z])/g, ' $1')
      .toLowerCase()
      .replace(/^./, (m) => m.toUpperCase());
    if (key === 'maxUsers' && typeof value === 'number')
      return [value < 0 ? 'Unlimited seats' : `Up to ${value} team members`];
    if (typeof value === 'boolean') return [value ? label : `No ${label.toLowerCase()}`];
    return [`${label}: ${String(value)}`];
  });
}
export function seatSummary(data: Entitlements) {
  const used = data.usage.users + data.usage.pendingInvitations;
  const cap = data.limits.maxUsers;
  return {
    usedText: cap === null ? `${used} used` : `${used} of ${cap} used`,
    remainingText:
      cap === null
        ? 'No seat limit configured'
        : `${Math.max(0, cap - used)} seat${cap - used === 1 ? '' : 's'} remaining`,
    percent:
      cap === null
        ? null
        : Math.min(100, Math.round((used / Math.max(1, cap)) * 100)),
  };
}
/** Invoice data is not trusted as a spreadsheet formula. */
export function csvCell(value: string | number) {
  const text = String(value);
  const safe = /^[\s\uFEFF]*[=+@-]/u.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}
export function navigateExternal(url: string) {
  const target = new URL(url, window.location.origin);
  if (target.origin !== window.location.origin && target.protocol !== 'https:')
    throw new Error('Billing returned an invalid link.');
  window.location.assign(target.href);
}

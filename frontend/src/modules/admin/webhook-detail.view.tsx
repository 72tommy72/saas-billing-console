// Layout and utility classes follow the supplied Stitch webhook event detail screen.
import { useState } from 'react';
import type { WebhookEventDetail } from '../../api/contracts';
import { PlatformShell } from '../../components/platform-shell';
import type { WorkspaceViewProps } from '../../components/workspace';
import { statusClasses } from '../billing/format';

interface Props extends WorkspaceViewProps {
  event: WebhookEventDetail;
  notice: string;
  error: string;
  busy: boolean;
  retry: () => void;
}
function when(value?: string | null) {
  return value
    ? new Date(value).toLocaleString('en-US', {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: 'UTC',
      })
    : '—';
}
export function WebhookDetailView(p: Props) {
  const [copied, setCopied] = useState(false);
  const payload = JSON.stringify(p.event.payload ?? {}, null, 2);
  const bytes = new TextEncoder().encode(payload).length;
  return (
    <PlatformShell {...p} active="webhooks">
      <div className="max-w-7xl mx-auto px-space-lg py-space-lg flex flex-col gap-space-lg">
        <nav className="flex items-center gap-space-xs font-caption text-caption text-on-surface-variant">
          <a className="hover:text-primary" href="/admin/webhooks">
            {'Webhooks'}
          </a>
          <span className="material-symbols-outlined text-[14px]">
            {'chevron_right'}
          </span>
          <span className="font-mono-data text-[12px] text-on-surface">
            {p.event.stripeEventId}
          </span>
        </nav>
        <div className="flex flex-col gap-space-md lg:flex-row lg:items-start lg:justify-between">
          <div>
            <h1 className="font-page-title text-page-title text-on-surface font-mono-data">
              {p.event.type}
            </h1>
            <div className="flex flex-wrap items-center gap-space-sm mt-space-xs">
              <span
                className={`inline-flex items-center gap-1 px-space-sm py-0.5 rounded-full font-caption-medium text-caption-medium ${statusClasses(p.event.status)}`}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-current" />
                {p.event.status}
              </span>
              <span className="font-caption text-caption text-on-surface-variant">
                {`Attempts: ${p.event.attempts}`}
              </span>
            </div>
          </div>
          {(p.event.status === 'FAILED' || p.event.status === 'PENDING') && (
            <button
              type="button"
              className="h-10 px-space-lg rounded-lg bg-primary text-on-primary font-body-medium text-body-medium w-fit disabled:opacity-60"
              onClick={p.retry}
              disabled={p.busy}
            >
              {p.busy ? 'Re-processing…' : 'Re-process event'}
            </button>
          )}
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
        {p.event.lastError && (
          <div className="rounded-xl bg-error-container px-space-lg py-space-md">
            <p className="font-body-medium text-body-medium text-on-error-container">
              {'Last error'}
            </p>
            <p className="font-body-dense text-body-dense text-on-error-container/90 break-words">
              {p.event.lastError}
            </p>
          </div>
        )}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-space-sm">
          {[
            ['Stripe event id', p.event.stripeEventId],
            ['Stripe created at', when(p.event.eventCreatedAt)],
            ['Received at', when(p.event.createdAt)],
            ['Last attempt', when(p.event.updatedAt)],
            ['Processed at', when(p.event.processedAt)],
            ['Attempts', String(p.event.attempts)],
            ['Notes', p.event.notes ?? '—'],
            ['Local record id', p.event.id],
          ].map(([label, value]) => (
            <div
              key={label}
              className="rounded-lg bg-surface-container-lowest shadow-sm px-space-md py-space-sm"
            >
              <p className="font-caption text-caption text-on-surface-variant uppercase tracking-wider">
                {label}
              </p>
              <p className="font-mono-data text-[12px] text-on-surface break-all">
                {value}
              </p>
            </div>
          ))}
        </div>
        <section className="bg-surface-container-lowest rounded-xl shadow-sm p-space-lg flex flex-col gap-space-sm">
          <div className="flex flex-wrap items-center justify-between gap-space-sm">
            <h2 className="font-section-title text-section-title text-on-surface inline-flex items-center gap-space-xs">
              <span className="material-symbols-outlined text-[20px] text-primary">
                {'code'}
              </span>
              {'Stripe event payload'}
              <span className="font-caption text-caption text-on-surface-variant">
                {`${bytes} bytes`}
              </span>
            </h2>
            <button
              type="button"
              className="font-caption-medium text-caption-medium text-primary hover:underline"
              onClick={() => {
                void navigator.clipboard?.writeText(payload).then(() => {
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                });
              }}
            >
              {copied ? 'Copied' : 'Copy JSON'}
            </button>
          </div>
          <pre className="max-h-[32rem] overflow-auto rounded-lg bg-[#111827] text-[#e5e7eb] p-space-md font-mono-data text-[12px] leading-5">
            {payload}
          </pre>
          <p className="font-caption text-caption text-on-surface-variant">
            {
              'The payload is stored exactly as Stripe sent it; retries re-run from this copy, not from Stripe.'
            }
          </p>
        </section>
      </div>
    </PlatformShell>
  );
}

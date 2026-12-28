import type { ReactNode } from 'react';
import type { WorkspaceViewProps } from './workspace';

export type PlatformSection =
  'overview' | 'companies' | 'plans' | 'webhooks' | 'audit' | 'reconciliation';
const items: {
  key: PlatformSection;
  href: string;
  icon: string;
  label: string;
}[] = [
  { key: 'overview', href: '/admin', icon: 'dashboard', label: 'Overview' },
  {
    key: 'companies',
    href: '/admin/companies',
    icon: 'domain',
    label: 'Companies',
  },
  { key: 'plans', href: '/admin/plans', icon: 'layers', label: 'Plans' },
  {
    key: 'webhooks',
    href: '/admin/webhooks',
    icon: 'webhook',
    label: 'Webhooks',
  },
  {
    key: 'audit',
    href: '/admin/audit-log',
    icon: 'receipt_long',
    label: 'Audit log',
  },
  {
    key: 'reconciliation',
    href: '/admin/reconciliation',
    icon: 'sync_alt',
    label: 'Reconciliation',
  },
];

/** Operator shell for the platform console, following the supplied Stitch screens. */
export function PlatformShell(
  p: WorkspaceViewProps & { active: PlatformSection; children: ReactNode },
) {
  return (
    <div className="bg-background font-body-default text-on-surface antialiased workspace-frame">
      <aside className="fixed left-0 top-0 h-full w-60 bg-[#0b1020] text-white z-50 flex flex-col justify-between platform-sidebar">
        <div className="flex flex-col">
          <div className="h-16 px-space-lg flex items-center gap-space-sm">
            <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center">
              <span className="material-symbols-outlined text-[20px] text-white">
                {'credit_card'}
              </span>
            </div>
            <span className="font-section-title text-section-title text-white tracking-tight">
              {'Billing Console'}
            </span>
            <span className="px-space-xs py-0.5 rounded-full bg-primary-container text-on-primary font-caption-medium text-caption-medium uppercase tracking-wider">
              {'Platform'}
            </span>
          </div>
          <nav className="flex flex-col gap-space-xs px-space-sm pt-space-md">
            {items.map((item) => (
              <a
                key={item.key}
                aria-current={p.active === item.key ? 'page' : undefined}
                className={
                  'flex items-center gap-space-sm px-space-sm py-space-sm rounded-lg ' +
                  (p.active === item.key
                    ? 'bg-primary-container text-white font-body-medium'
                    : 'text-white/70 font-body-dense hover:bg-white/10 hover:text-white transition-colors')
                }
                href={item.href}
              >
                <span className="material-symbols-outlined text-[20px]">
                  {item.icon}
                </span>
                <span>{item.label}</span>
              </a>
            ))}
          </nav>
        </div>
        <div className="p-space-md border-t border-white/10 flex items-center justify-between">
          <span className="font-caption text-caption text-white/60">
            {'Production Engine'}
          </span>
          <span className="font-caption text-caption text-white/40">
            {'v2.14'}
          </span>
        </div>
      </aside>
      <div className="pl-60 workspace-content">
        <header className="fixed top-0 left-60 right-0 h-16 bg-surface-container-lowest border-b border-surface-container-highest z-40 flex items-center justify-between px-space-lg workspace-header">
          <div className="flex items-center gap-space-sm">
            <span className="inline-flex items-center gap-space-xs px-space-sm py-0.5 rounded-full bg-surface-container-low font-caption-medium text-caption-medium text-on-surface-variant">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              {'Production US-East'}
            </span>
            <span className="font-caption text-caption text-on-surface-variant uppercase tracking-wider">
              {'Platform Console'}
            </span>
          </div>
          <div className="flex items-center gap-space-md">
            <div className="flex flex-col items-end workspace-identity">
              <span className="font-body-medium text-body-medium text-on-surface">
                {'Platform Operator'}
              </span>
              <span className="font-caption text-caption text-primary">
                {'Super admin'}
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
        </header>
        <main className="w-full min-h-screen pt-16 bg-background workspace-main">
          {p.children}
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
        <nav className="workspace-mobile" aria-label="Platform console">
          {items.map((item) => (
            <a
              key={item.key}
              href={item.href}
              aria-current={p.active === item.key ? 'page' : undefined}
            >
              {item.label}
            </a>
          ))}
        </nav>
      </div>
    </div>
  );
}

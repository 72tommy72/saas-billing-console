import type { ReactNode } from 'react';
import type { WorkspaceViewProps } from './workspace';

/** Shared shell for the four Stitch customer workspace screens. */
export function WorkspaceShell(
  p: WorkspaceViewProps & {
    active:
      | 'overview'
      | 'subscription'
      | 'invoices'
      | 'payments'
      | 'team'
      | 'audit'
      | 'settings'
      | 'security';
    children: ReactNode;
  },
) {
  return (
    <div className="bg-background font-body-default text-on-surface antialiased workspace-frame">
      <aside className="fixed left-0 top-0 h-full w-60 bg-surface-container-lowest border-r border-surface-container-highest z-50 flex flex-col justify-between workspace-sidebar">
        <div className="flex flex-col">
          <div className="h-16 px-space-lg flex items-center gap-space-sm">
            <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center text-on-primary shadow-sm">
              <span className="material-symbols-outlined text-[20px]">
                {'credit_card'}
              </span>
            </div>
            <span className="font-section-title text-section-title text-on-surface tracking-tight">
              {'Billing Console'}
            </span>
          </div>
          <nav className="flex flex-col gap-space-xs px-space-sm pt-space-md">
            <a
              aria-current={p.active === 'overview' ? 'page' : undefined}
              className={
                'flex items-center gap-space-sm px-space-sm py-space-sm rounded-lg ' +
                (p.active === 'overview'
                  ? 'transition-colors bg-surface-container-high text-primary font-body-medium'
                  : 'text-on-surface-variant font-body-dense hover:bg-surface-container-high hover:text-on-surface transition-colors')
              }
              href="/overview"
            >
              <span className="material-symbols-outlined text-[20px]">
                {'dashboard'}
              </span>
              <span>{'Overview'}</span>
            </a>
            <a
              aria-current={p.active === 'subscription' ? 'page' : undefined}
              className={
                'flex items-center gap-space-sm px-space-sm py-space-sm rounded-lg ' +
                (p.active === 'subscription'
                  ? 'transition-colors bg-surface-container-high text-primary font-body-medium'
                  : 'text-on-surface-variant font-body-dense hover:bg-surface-container-high hover:text-on-surface transition-colors')
              }
              href="/subscription"
            >
              <span className="material-symbols-outlined text-[20px]">
                {'autorenew'}
              </span>
              <span>{'Subscription'}</span>
            </a>
            <a
              aria-current={p.active === 'invoices' ? 'page' : undefined}
              className={
                'flex items-center gap-space-sm px-space-sm py-space-sm rounded-lg ' +
                (p.active === 'invoices'
                  ? 'transition-colors bg-surface-container-high text-primary font-body-medium'
                  : 'text-on-surface-variant font-body-dense hover:bg-surface-container-high hover:text-on-surface transition-colors')
              }
              href="/invoices"
            >
              <span className="material-symbols-outlined text-[20px]">
                {'receipt_long'}
              </span>
              <span>{'Invoices'}</span>
            </a>
            <a
              aria-current={p.active === 'payments' ? 'page' : undefined}
              className={
                'flex items-center gap-space-sm px-space-sm py-space-sm rounded-lg ' +
                (p.active === 'payments'
                  ? 'transition-colors bg-surface-container-high text-primary font-body-medium'
                  : 'text-on-surface-variant font-body-dense hover:bg-surface-container-high hover:text-on-surface transition-colors')
              }
              href="/payments"
            >
              <span className="material-symbols-outlined text-[20px]">
                {'payments'}
              </span>
              <span>{'Payments'}</span>
            </a>
            <a
              aria-current={p.active === 'team' ? 'page' : undefined}
              className={
                'flex items-center gap-space-sm px-space-sm py-space-sm rounded-lg ' +
                (p.active === 'team'
                  ? 'transition-colors bg-surface-container-high text-primary font-body-medium'
                  : 'text-on-surface-variant font-body-dense hover:bg-surface-container-high hover:text-on-surface transition-colors')
              }
              href="/team"
            >
              <span className="material-symbols-outlined text-[20px]">
                {'group'}
              </span>
              <span>{'Team'}</span>
            </a>
            <a
              aria-current={p.active === 'audit' ? 'page' : undefined}
              className={
                'flex items-center gap-space-sm px-space-sm py-space-sm rounded-lg ' +
                (p.active === 'audit'
                  ? 'transition-colors bg-surface-container-high text-primary font-body-medium'
                  : 'text-on-surface-variant font-body-dense hover:bg-surface-container-high hover:text-on-surface transition-colors')
              }
              href="/audit-log"
            >
              <span className="material-symbols-outlined text-[20px]">
                {'history'}
              </span>
              <span>{'Audit log'}</span>
            </a>
            <a
              aria-current={p.active === 'settings' ? 'page' : undefined}
              className={
                'flex items-center gap-space-sm px-space-sm py-space-sm rounded-lg ' +
                (p.active === 'settings'
                  ? 'transition-colors bg-surface-container-high text-primary font-body-medium'
                  : 'text-on-surface-variant font-body-dense hover:bg-surface-container-high hover:text-on-surface transition-colors')
              }
              href="/settings"
            >
              <span className="material-symbols-outlined text-[20px]">
                {'settings'}
              </span>
              <span>{'Settings'}</span>
            </a>
            {p.me.role === 'SUPER_ADMIN' && (
              <a
                className="mt-space-xs flex items-center gap-space-sm px-space-sm py-space-sm rounded-lg bg-inverse-surface text-inverse-on-surface font-body-dense hover:opacity-90 transition-opacity"
                href="/admin"
              >
                <span className="material-symbols-outlined text-[20px]">
                  {'shield_person'}
                </span>
                <span>{'Platform console'}</span>
              </a>
            )}
          </nav>
        </div>
        <div className="p-space-md border-t border-surface-container-highest">
          <div className="flex items-center gap-space-sm px-space-sm py-space-xs">
            <span className="material-symbols-outlined text-secondary text-[20px]">
              {'help'}
            </span>
            <span className="font-caption text-caption text-secondary">
              {p.demo ? 'Local simulator' : 'Workspace'}
            </span>
          </div>
        </div>
      </aside>
      <div className="pl-60 workspace-content">
        <header className="fixed top-0 left-60 right-0 h-16 bg-surface-container-lowest border-b border-surface-container-highest z-40 flex items-center justify-between px-space-lg workspace-header">
          <div className="flex items-center gap-space-sm">
            <span className="font-caption text-caption text-on-surface-variant uppercase tracking-wider">
              {'Console'}
            </span>
            <span className="material-symbols-outlined text-outline-variant text-[16px]">
              {'chevron_right'}
            </span>
            <span className="font-label-default text-label-default text-on-surface">
              {'Recurring Engine'}
            </span>
          </div>
          <div className="flex items-center gap-space-md">
            <div className="flex items-center gap-space-xs px-space-sm py-space-xs rounded-lg bg-surface-container-low text-on-surface">
              <span className="material-symbols-outlined text-secondary text-[18px]">
                {'domain'}
              </span>
              <span className="font-body-medium text-body-medium truncate max-w-[34vw] sm:max-w-xs">
                {p.me.company.name}
              </span>
              <span className="material-symbols-outlined text-secondary text-[16px]">
                {'unfold_more'}
              </span>
            </div>
            <div className="h-6 w-px bg-surface-container-highest"></div>
            <div className="flex items-center gap-space-sm workspace-identity">
              <div className="flex flex-col items-end">
                <div className="flex items-center gap-space-xs">
                  <span className="font-body-medium text-body-medium text-on-surface truncate max-w-[27vw] sm:max-w-xs">
                    {p.me.name ?? p.me.email}
                  </span>
                  <span className="px-space-xs py-0.5 rounded-full bg-primary-fixed text-on-primary-fixed-variant font-caption-medium text-caption-medium">
                    {p.me.role === 'USER' ? 'Member' : 'Admin'}
                  </span>
                </div>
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
        <nav className="workspace-mobile" aria-label="Mobile workspace">
          <a
            href="/overview"
            aria-current={p.active === 'overview' ? 'page' : undefined}
          >
            Overview
          </a>
          <a
            href="/subscription"
            aria-current={p.active === 'subscription' ? 'page' : undefined}
          >
            Subscription
          </a>
          <a
            href="/invoices"
            aria-current={p.active === 'invoices' ? 'page' : undefined}
          >
            Invoices
          </a>
        </nav>
      </div>
    </div>
  );
}

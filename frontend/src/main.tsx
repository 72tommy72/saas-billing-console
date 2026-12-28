import { createRoot } from 'react-dom/client';
import { useEffect, useState } from 'react';
import { api, ApiError } from './api/client';
import { AuthPage } from './modules/auth/auth-page';
import {
  CheckoutSuccessPage,
  FirstPlanPage,
  SimulatedCheckoutPage,
} from './modules/billing/checkout-page';
import { CheckoutCancelView } from './modules/billing/checkout-cancel.view';
import {
  InvoiceDetailPage,
  InvoiceListPage,
} from './modules/billing/invoice-page';
import { SubscriptionPage } from './modules/billing/subscription-page';
import { OverviewPage } from './modules/overview/overview-page';
import { TeamPage } from './modules/team/team-page';
import { PaymentsPage } from './modules/payments/payments-page';
import { AuditPage } from './modules/audit/audit-page';
import { SettingsPage } from './modules/settings/settings-page';
import { SecurityPage } from './modules/settings/security-page';
import { AdminOverviewPage } from './modules/admin/overview-page';
import { CompaniesPage } from './modules/admin/companies-page';
import { PlansPage } from './modules/admin/plans-page';
import { NewPlanPage, PlanEditorPage } from './modules/admin/plan-editor-page';
import { WebhooksPage } from './modules/admin/webhooks-page';
import { WebhookDetailPage } from './modules/admin/webhook-detail-page';
import { ReconciliationPage } from './modules/admin/reconciliation-page';
import { PricingPage } from './modules/pricing/pricing-page';
import { AcceptInvitationPage } from './modules/invite/accept-invitation-page';
import { ScreenState } from './components/screen-state';
import { useResource } from './components/use-resource';
import './styles.css';

const path = window.location.pathname.replace(/\/$/, '') || '/';
const publicPaths = new Set([
  '/login',
  '/signup',
  '/verify-email',
  '/forgot-password',
  '/reset-password',
  '/confirm-email-change',
]);
async function getMe() {
  return api.me().catch((err: unknown) => {
    if (err instanceof ApiError && err.status === 401) return null;
    throw err;
  });
}
function Workspace({ demo }: { demo: boolean }) {
  const { data, error, reload } = useResource(getMe);
  const [logoutError, setLogoutError] = useState(false);
  useEffect(() => {
    if (data === null) window.location.replace('/login');
  }, [data]);
  if (error)
    return (
      <ScreenState title="Could not load workspace">
        <p>{error}</p>
        <button className="text-primary underline" onClick={reload}>
          Try again
        </button>
      </ScreenState>
    );
  if (!data) return <ScreenState title="Loading workspace…" />;
  const logout = () => {
    void api.logout().then(
      () => window.location.assign('/login'),
      () => setLogoutError(true),
    );
  };
  const props = { me: data, logout, demo };
  let view;
  if (logoutError)
    view = (
      <ScreenState title="Could not sign out">
        <button className="text-primary underline" onClick={logout}>
          Retry sign out
        </button>
      </ScreenState>
    );
  else if (data.role === 'USER')
    view = (
      <ScreenState title="Administrator access required">
        <p>
          Company admins can manage billing, invoices, the team and settings.
        </p>
        <a href="/settings/security" className="text-primary underline mr-4">
          Your account security
        </a>
        <button className="text-primary underline" onClick={logout}>
          Sign out
        </button>
      </ScreenState>
    );
  else if (path === '/' || path === '/overview')
    view = <OverviewPage {...props} />;
  else if (path === '/plans') view = <FirstPlanPage {...props} />;
  else if (path === '/billing/success')
    view = <CheckoutSuccessPage demo={demo} />;
  else if (path === '/billing/cancel') view = <CheckoutCancelView />;
  else if (path === '/subscription' || path === '/billing')
    view = <SubscriptionPage {...props} />;
  else if (path === '/invoices') view = <InvoiceListPage {...props} />;
  else if (/^\/invoices\/[a-zA-Z0-9-]+$/.test(path))
    view = <InvoiceDetailPage {...props} id={path.split('/')[2]} />;
  else if (path === '/payments') view = <PaymentsPage {...props} />;
  else if (path === '/team') view = <TeamPage {...props} />;
  else if (path === '/audit-log')
    view = <AuditPage {...props} scope="company" />;
  else if (path === '/settings') view = <SettingsPage {...props} />;
  else if (path === '/settings/security') view = <SecurityPage {...props} />;
  else if (path === '/admin' && data.role === 'SUPER_ADMIN')
    view = <AdminOverviewPage {...props} />;
  else if (path === '/admin/companies' && data.role === 'SUPER_ADMIN')
    view = <CompaniesPage {...props} />;
  else if (path === '/admin/plans' && data.role === 'SUPER_ADMIN')
    view = <PlansPage {...props} />;
  else if (path === '/admin/plans/new' && data.role === 'SUPER_ADMIN')
    view = <NewPlanPage {...props} />;
  else if (
    /^\/admin\/plans\/[a-zA-Z0-9-]+$/.test(path) &&
    data.role === 'SUPER_ADMIN'
  )
    view = <PlanEditorPage {...props} id={path.split('/')[3]} />;
  else if (path === '/admin/webhooks' && data.role === 'SUPER_ADMIN')
    view = <WebhooksPage {...props} />;
  else if (
    /^\/admin\/webhooks\/[a-zA-Z0-9-]+$/.test(path) &&
    data.role === 'SUPER_ADMIN'
  )
    view = <WebhookDetailPage {...props} id={path.split('/')[3]} />;
  else if (path === '/admin/audit-log' && data.role === 'SUPER_ADMIN')
    view = <AuditPage {...props} scope="platform" />;
  else if (path === '/admin/reconciliation' && data.role === 'SUPER_ADMIN')
    view = <ReconciliationPage {...props} />;
  else if (demo && /^\/demo-stripe\/checkout\/cs_[A-Za-z0-9_]+$/.test(path))
    view = <SimulatedCheckoutPage id={path.split('/')[3]} />;
  else if (demo && path === '/demo-stripe/portal')
    view = (
      <ScreenState title="Simulated billing portal">
        <p>
          Card details and payment methods are not available in the local
          simulator.
        </p>
        <a
          href="/subscription"
          className="inline-block mt-4 text-primary underline"
        >
          Return to billing
        </a>
      </ScreenState>
    );
  else
    view = (
      <ScreenState title="Page not found">
        <a href="/overview" className="text-primary underline">
          Back to overview
        </a>
      </ScreenState>
    );
  return view;
}
function App() {
  const { data } = useResource(api.config);
  if (path === '/pricing') return <PricingPage />;
  if (path === '/accept-invitation') return <AcceptInvitationPage />;
  return publicPaths.has(path) ? (
    <AuthPage route={path} demo={data?.simulated ?? false} />
  ) : (
    <Workspace demo={data?.simulated ?? false} />
  );
}
const root = document.getElementById('root');
if (root) createRoot(root).render(<App />);

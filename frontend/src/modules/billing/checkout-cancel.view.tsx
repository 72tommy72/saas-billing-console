// Layout and utility classes follow the supplied Stitch screen.

export function CheckoutCancelView() {
  return (
    <div className="bg-surface font-body-default text-on-surface antialiased">
      <main className="min-h-screen w-full flex items-center justify-center p-space-md sm:p-space-lg">
        <div className="flex flex-col w-full items-center justify-center py-space-xl">
          <div className="relative w-full max-w-[540px]">
            <div className="absolute -top-10 -left-10 w-48 h-48 bg-primary/5 rounded-full blur-3xl pointer-events-none"></div>
            <div className="absolute -bottom-10 -right-10 w-48 h-48 bg-secondary-fixed/30 rounded-full blur-3xl pointer-events-none"></div>
            <div className="relative w-full bg-surface-container-lowest rounded-2xl shadow-xl shadow-slate-900/5 p-8 sm:p-12 flex flex-col items-center text-center transition-all duration-300">
              <div className="flex items-center gap-2.5 mb-8">
                <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center text-on-primary shadow-sm shadow-primary/20">
                  <span className="material-symbols-outlined text-[18px]">
                    {'account_balance_wallet'}
                  </span>
                </div>
                <span className="font-section-title text-section-title tracking-tight text-on-surface">
                  {'Billing Console'}
                </span>
              </div>
              <div className="relative mb-6">
                <div className="w-16 h-16 rounded-full bg-surface-container-low flex items-center justify-center text-secondary shadow-inner">
                  <span className="material-symbols-outlined text-[28px]">
                    {'remove_shopping_cart'}
                  </span>
                </div>
                <div className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-surface-container-lowest flex items-center justify-center shadow-sm">
                  <span className="material-symbols-outlined text-[14px] text-outline">
                    {'close'}
                  </span>
                </div>
              </div>
              <h1 className="font-page-title-mobile sm:font-page-title text-page-title-mobile sm:text-page-title text-on-surface mb-3 tracking-tight">
                {' Checkout canceled '}
              </h1>
              <p className="font-body-default text-body-default text-on-surface-variant max-w-sm mb-8 leading-relaxed">
                {
                  'You left checkout before finishing here. You can return to your plans or check your workspace for an existing subscription.'
                }
              </p>
              <div className="w-full bg-surface-container-low rounded-xl p-4 mb-8 text-left flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-surface-container-highest flex items-center justify-center text-primary">
                    <span className="material-symbols-outlined text-[20px]">
                      {'layers'}
                    </span>
                  </div>
                  <div>
                    <div className="font-label-default text-label-default text-on-surface font-semibold">
                      {'Subscription checkout'}
                    </div>
                    <div className="font-caption text-caption text-secondary">
                      {'Checkout not confirmed'}
                    </div>
                  </div>
                </div>
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-surface-container-highest text-secondary uppercase tracking-wider">
                  {'Canceled'}
                </span>
              </div>
              <div className="w-full flex flex-col gap-3">
                <button
                  className="w-full h-10 px-4 bg-primary text-on-primary font-body-medium text-body-medium rounded-lg flex items-center justify-center gap-2 shadow-sm shadow-primary/25 hover:bg-primary-container active:bg-tertiary transition-all"
                  type="button"
                  onClick={() => window.location.assign('/plans')}
                >
                  <span className="material-symbols-outlined text-[18px]">
                    {'arrow_back'}
                  </span>
                  <span>{'Back to plans'}</span>
                </button>
                <button
                  className="w-full h-10 px-4 bg-surface-container-lowest hover:bg-surface-container-low text-on-surface font-body-medium text-body-medium rounded-lg shadow-sm flex items-center justify-center gap-2 transition-all"
                  type="button"
                  onClick={() => window.location.assign('/overview')}
                >
                  <span className="material-symbols-outlined text-[18px] text-secondary">
                    {'grid_view'}
                  </span>
                  <span>{'Go to dashboard'}</span>
                </button>
              </div>
              <div className="mt-8 pt-6 w-full flex items-start gap-2.5 text-left bg-surface-container-low/60 rounded-xl p-3.5">
                <span className="material-symbols-outlined text-secondary text-[18px] mt-0.5 shrink-0">
                  {'help_outline'}
                </span>
                <p className="font-mono-data text-mono-data text-secondary leading-snug">
                  {
                    'You can choose a plan and start checkout again from the workspace.'
                  }
                </p>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

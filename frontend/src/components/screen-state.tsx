import type { ReactNode } from 'react';
export function ScreenState({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) {
  return (
    <main className="min-h-screen bg-background text-on-surface font-body-default grid place-items-center px-4">
      <section className="w-full max-w-md rounded-xl bg-surface-container-lowest p-space-lg shadow-sm">
        <div className="mb-5 flex items-center gap-2 text-primary">
          <span className="material-symbols-outlined">credit_card</span>
          <span className="font-semibold">Billing Console</span>
        </div>
        <h1 className="text-page-title font-page-title mb-3">{title}</h1>
        {children}
      </section>
    </main>
  );
}
export function ActionButton({
  children,
  disabled,
}: {
  children: ReactNode;
  disabled?: boolean;
}) {
  return (
    <button
      disabled={disabled}
      className="mt-4 w-full h-11 rounded-lg bg-primary text-on-primary font-semibold"
      type="submit"
    >
      {children}
    </button>
  );
}

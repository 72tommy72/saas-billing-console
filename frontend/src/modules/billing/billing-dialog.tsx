import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';

/** Uses the subscription export's cancellation dialog for billing confirmations. */
export function BillingDialog({
  title,
  subtitle,
  destructive = false,
  onClose,
  children,
  actions,
}: {
  title: string;
  subtitle: string;
  destructive?: boolean;
  onClose: () => void;
  children: ReactNode;
  actions: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = ref.current;
    if (node && !node.open) node.showModal();
    return () => {
      if (node?.open) node.close();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      aria-label={title}
      className="w-[calc(100%_-_2rem)] max-w-[540px] max-h-[calc(100dvh_-_2rem)] rounded-xl bg-surface-container-lowest p-0 shadow-xl text-on-surface backdrop:bg-slate-900/40 backdrop:backdrop-blur-[2px] font-body-default"
    >
      <div className="p-space-lg pb-space-md flex items-start justify-between">
        <div className="flex items-center gap-space-sm">
          <div
            className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${destructive ? 'bg-error-container text-error' : 'bg-secondary-container text-primary'}`}
          >
            <span
              className="material-symbols-outlined text-[22px]"
              aria-hidden="true"
            >
              {destructive ? 'warning' : 'swap_horiz'}
            </span>
          </div>
          <div>
            <h3 className="font-section-title text-section-title text-on-surface">
              {title}
            </h3>
            <p className="font-caption text-caption text-secondary">
              {subtitle}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close dialog"
          className="w-8 h-8 rounded-lg flex items-center justify-center text-secondary hover:text-on-surface hover:bg-surface-container transition-colors"
        >
          <span
            className="material-symbols-outlined text-[20px]"
            aria-hidden="true"
          >
            close
          </span>
        </button>
      </div>
      <div className="px-space-lg py-space-sm flex flex-col gap-space-md">
        {children}
      </div>
      <div className="p-space-lg pt-space-md bg-surface-container-low flex flex-col-reverse sm:flex-row items-center justify-end gap-space-sm mt-space-md">
        {actions}
      </div>
    </dialog>
  );
}

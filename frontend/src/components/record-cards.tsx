import type { ReactNode } from 'react';

export interface RecordField {
  label: string;
  value: ReactNode;
  /** Long free text may wrap; everything else stays on one line. */
  multiline?: boolean;
}
export interface RecordRow {
  id: string;
  fields: RecordField[];
  actions?: ReactNode;
}

/**
 * Phone layout for the console tables: one card per row, one field per line, so a
 * narrow screen never scrolls sideways or clips a status chip.
 */
export function RecordCards({
  label,
  rows,
  empty,
}: {
  label: string;
  rows: RecordRow[];
  empty: string;
}) {
  return (
    <div
      className="px-space-md pb-space-md md:hidden"
      data-record-cards={label}
    >
      {rows.length ? (
        <ul aria-label={label} className="space-y-space-sm">
          {rows.map((row) => (
            <li
              key={row.id}
              className="rounded-xl bg-surface-container-low/50 p-space-md shadow-sm"
            >
              <dl className="space-y-space-sm">
                {row.fields.map((field) => (
                  <div key={field.label}>
                    <dt className="font-caption text-caption text-on-surface-variant">
                      {field.label}
                    </dt>
                    <dd
                      className={`mt-0.5 font-body-medium text-body-medium text-on-surface ${field.multiline ? 'text-pretty [overflow-wrap:anywhere]' : 'whitespace-nowrap'}`}
                    >
                      {field.value}
                    </dd>
                  </div>
                ))}
              </dl>
              {row.actions && (
                <div className="mt-space-sm flex flex-wrap items-center gap-space-xs">
                  {row.actions}
                </div>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-xl bg-surface-container-low/50 p-space-md font-body-dense text-body-dense text-secondary">
          {empty}
        </p>
      )}
    </div>
  );
}

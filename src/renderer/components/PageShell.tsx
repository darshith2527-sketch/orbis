import type { ReactNode } from 'react';

/**
 * The shared frame for every internal ORBIS page.
 *
 * All internal destinations use this, so they share one header rhythm, one
 * content width and one scroll behaviour. That is what stops the internal pages
 * from looking like six separate apps.
 */
export function PageShell({
  title,
  subtitle,
  toolbar,
  children,
}: {
  title: string;
  subtitle?: string;
  toolbar?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-4xl px-8 py-8">
        <header className="mb-6 flex items-end gap-4">
          <div className="min-w-0">
            <h1 className="text-xl font-semibold text-text">{title}</h1>
            {subtitle && <p className="mt-0.5 text-tiny text-text-faint">{subtitle}</p>}
          </div>
          {toolbar && <div className="ml-auto shrink-0">{toolbar}</div>}
        </header>
        {children}
      </div>
    </div>
  );
}

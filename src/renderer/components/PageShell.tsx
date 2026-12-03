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
    <div className="orbis-page-in h-full overflow-y-auto bg-bg">
      <div className="mx-auto max-w-5xl px-[clamp(20px,4vw,40px)] py-9">
        <header className="mb-7 flex flex-wrap items-end gap-4">
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold tracking-tight text-text">{title}</h1>
            {subtitle && <p className="mt-1 text-base text-text-dim">{subtitle}</p>}
          </div>
          {toolbar && <div className="ml-auto shrink-0">{toolbar}</div>}
        </header>
        {children}
      </div>
    </div>
  );
}

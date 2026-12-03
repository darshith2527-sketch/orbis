import { useEffect, useRef } from 'react';
import { Compass, Frown, WifiOff } from 'lucide-react';
import type { LoadError } from '../../shared/types';
import { CRASH_CODE_PREFIX } from '../../shared/ipc';
import { Button } from './ui';

/**
 * The region the Chromium view occupies.
 *
 * The webpage is a native view composited over the window, not a DOM node, so
 * this component's only job is to measure its own rectangle and tell the main
 * process where to put the page. The empty state renders behind that rectangle
 * and is uncovered when the tab has no page. The error panel works the same
 * way: App hides the native view while the active tab has a load error.
 */
export function PageArea({
  hasPage,
  loadError,
  onRetry,
  onNavigate,
}: {
  hasPage: boolean;
  loadError: LoadError | null;
  onRetry: () => void;
  onNavigate: (url: string) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const report = () => {
      const r = el.getBoundingClientRect();
      void window.orbis.setViewBounds({
        x: r.left,
        y: r.top,
        width: r.width,
        height: r.height,
      });
    };

    report();
    const observer = new ResizeObserver(report);
    observer.observe(el);
    window.addEventListener('resize', report);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', report);
    };
  }, []);

  return (
    <div ref={ref} className="relative min-w-0 flex-1 bg-sunken">
      {loadError && <LoadErrorPanel error={loadError} onRetry={onRetry} onNavigate={onNavigate} />}
      {!hasPage && !loadError && (
        <div className="grid h-full place-items-center">
          <div className="max-w-sm text-center">
            <Compass size={26} className="mx-auto mb-3 text-text-faint/60" aria-hidden />
            <p className="text-small text-text">This tab is empty</p>
            <p className="mt-1 text-tiny leading-relaxed text-text-faint">
              Type a web address above to start browsing. This tab keeps its own history, separate
              from every other tab.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

/** Chromium net errors that switching to http:// cannot fix. */
const HTTP_CANNOT_HELP = new Set([
  -105, // ERR_NAME_NOT_RESOLVED
  -106, // ERR_INTERNET_DISCONNECTED
  -137, // ERR_NAME_RESOLUTION_FAILED
]);

/**
 * Shown when Chromium could not load the page. For an https:// address that
 * failed, plain http:// is offered as an explicit choice — never a silent
 * downgrade, so the user always knows when a connection is unencrypted.
 */
function LoadErrorPanel({
  error,
  onRetry,
  onNavigate,
}: {
  error: LoadError;
  onRetry: () => void;
  onNavigate: (url: string) => void;
}) {
  if (error.code?.startsWith(CRASH_CODE_PREFIX)) {
    return <CrashedPanel error={error} onReload={onRetry} />;
  }
  let host = error.url;
  try {
    host = new URL(error.url).host;
  } catch {
    /* keep the raw URL */
  }
  // Plain http:// can only help when the server exists but https failed (bad
  // certificate, closed port). It can't fix a name that doesn't resolve or a
  // machine that is offline, so it isn't offered for those.
  const chromiumCode = Number.parseInt(error.code ?? '', 10);
  const httpCannotHelp = HTTP_CANNOT_HELP.has(chromiumCode);
  const httpUrl =
    error.url.startsWith('https://') && !httpCannotHelp
      ? `http://${error.url.slice('https://'.length)}`
      : null;

  return (
    <div className="grid h-full place-items-center px-4">
      <div className="max-w-md text-center">
        <WifiOff size={26} className="mx-auto mb-3 text-text-faint/60" aria-hidden />
        <p className="text-small text-text">{host} couldn&apos;t be reached</p>
        <p className="selectable mt-1 break-all text-tiny leading-relaxed text-text-faint">{error.url}</p>
        {error.code && <p className="mt-2 font-mono text-tiny text-text-faint">{error.code}</p>}
        <div className="mt-4 flex justify-center gap-2">
          <Button variant="accent" onClick={onRetry}>
            Try again
          </Button>
          {httpUrl && (
            <Button
              onClick={() => onNavigate(httpUrl)}
              title="Opens the site over an unencrypted connection"
            >
              Try http:// (not secure)
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

/** Why a page process died, in words. Chromium's reasons are terse identifiers. */
const CRASH_REASON: Record<string, string> = {
  oom: 'It ran out of memory.',
  killed: 'The system stopped it.',
  crashed: 'Something went wrong inside the page.',
  'abnormal-exit': 'Something went wrong inside the page.',
  'launch-failed': 'ORBIS could not start it.',
  'integrity-failure': 'ORBIS could not start it safely.',
};

/** The page's process died. Reloading starts a fresh one; history is untouched. */
function CrashedPanel({ error, onReload }: { error: LoadError; onReload: () => void }) {
  const reason = error.code?.slice(CRASH_CODE_PREFIX.length).trim() ?? '';
  return (
    <div className="grid h-full place-items-center px-4">
      <div className="max-w-md text-center">
        <Frown size={26} className="mx-auto mb-3 text-text-faint/60" aria-hidden />
        <p className="text-small text-text">This page crashed</p>
        <p className="mt-1 text-tiny leading-relaxed text-text-faint">
          {CRASH_REASON[reason] ?? 'Something went wrong inside the page.'} Your other tabs are
          not affected.
        </p>
        <p className="selectable mt-1 break-all text-tiny text-text-faint">{error.url}</p>
        <div className="mt-4 flex justify-center">
          <Button variant="accent" onClick={onReload}>
            Reload page
          </Button>
        </div>
      </div>
    </div>
  );
}

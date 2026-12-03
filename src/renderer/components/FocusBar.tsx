import { Ban, Timer } from 'lucide-react';
import { Button } from './ui';
import { formatRemaining, type FocusSession } from '../lib/focusMode';

/**
 * The slim bar that stands in for the tab strip during a focus session: what
 * is running, how long is left, and the way out. It is also the window's drag
 * handle, and leaves room for the macOS window buttons.
 */
export function FocusBar({
  session,
  now,
  onEnd,
}: {
  session: FocusSession;
  now: number;
  onEnd: () => void;
}) {
  const left = session.endsAt !== null ? formatRemaining(session.endsAt - now) : null;
  const elapsed = formatRemaining(now - session.startedAt);
  return (
    <div className="drag-region orbis-fade-in flex h-9 shrink-0 items-center justify-center gap-3 bg-bg px-[88px]">
      <span className="flex items-center gap-1.5 text-small text-text-dim">
        <Timer size={13} className="text-accent-soft" aria-hidden />
        <span className="font-medium text-text">Focus Mode</span>
        <span className="tabular-nums" aria-live="off">
          {left ? `${left} left` : `${elapsed} so far`}
        </span>
        {session.blocked.length > 0 && (
          <span
            className="flex items-center gap-1 text-text-faint"
            title={`Kept closed: ${session.blocked.join(', ')}`}
          >
            <Ban size={11} aria-hidden />
            {session.blocked.length} {session.blocked.length === 1 ? 'site' : 'sites'} paused
          </span>
        )}
      </span>
      <Button size="sm" variant="subtle" onClick={onEnd} className="no-drag">
        End focus
      </Button>
    </div>
  );
}

/** Covers a tab whose page is on a blocked site, for as long as the session runs. */
export function FocusBlockedPanel({
  site,
  canBack,
  onBack,
  onEnd,
}: {
  site: string;
  canBack: boolean;
  onBack: () => void;
  onEnd: () => void;
}) {
  return (
    <div className="orbis-page-in absolute inset-0 grid place-items-center bg-bg px-4">
      <div className="max-w-sm text-center">
        <Timer size={26} className="mx-auto mb-3 text-accent-soft" aria-hidden />
        <p className="text-md text-text">{site} is paused while you focus</p>
        <p className="mt-1 text-small leading-relaxed text-text-faint">
          It is on your Focus Mode list. The tab and its history are kept; it opens again when the
          session ends.
        </p>
        <div className="mt-4 flex justify-center gap-2">
          {canBack && (
            <Button variant="subtle" onClick={onBack}>
              Go back
            </Button>
          )}
          <Button variant="accent" onClick={onEnd}>
            End focus
          </Button>
        </div>
      </div>
    </div>
  );
}

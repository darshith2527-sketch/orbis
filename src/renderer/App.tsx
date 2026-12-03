import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { BrowserState, LogRecord } from '../shared/types';
import { TabStrip } from './components/TabStrip';
import { Toolbar } from './components/Toolbar';
import { PageArea } from './components/PageArea';
import { Inspector } from './components/Inspector';
import { ValidationBadge } from './components/ValidationBadge';

/**
 * The only stateful component.
 *
 * It holds the mirrored engine state and passes it down; every other component
 * is a pure function of props. No navigation state lives in a child — if one
 * had a useState holding history, the architecture would be broken.
 */
export function App() {
  const [state, setState] = useState<BrowserState | null>(null);
  const [lastRecord, setLastRecord] = useState<LogRecord | null>(null);
  const [error, setError] = useState<string | null>(null);
  const errorTimer = useRef<number | null>(null);

  useEffect(() => {
    void window.orbis.getState().then((p) => {
      setState(p.state);
      setLastRecord(p.lastRecord);
    });
    return window.orbis.onStateChanged((p) => {
      setState(p.state);
      setLastRecord(p.lastRecord);
    });
  }, []);

  const flash = useCallback((reason: string) => {
    setError(reason);
    if (errorTimer.current) window.clearTimeout(errorTimer.current);
    errorTimer.current = window.setTimeout(() => setError(null), 2600);
  }, []);

  /** Every command goes through here, so a refusal always surfaces the same way. */
  const run = useCallback(
    async (fn: () => Promise<{ ok: boolean; reason?: string }>) => {
      const reply = await fn();
      if (!reply.ok && reply.reason) flash(humanise(reply.reason));
      return reply;
    },
    [flash],
  );

  const activeTab = useMemo(() => {
    if (!state?.activeTabId) return null;
    return state.tabs[state.activeTabId] ?? null;
  }, [state]);

  if (!state) {
    return <div className="grid h-full place-items-center text-muted">Starting ORBIS…</div>;
  }

  const canBack = !!activeTab && activeTab.currentIndex > 0;
  const canForward =
    !!activeTab && activeTab.currentIndex >= 0 && activeTab.currentIndex < activeTab.entries.length - 1;
  const current =
    activeTab && activeTab.currentIndex >= 0 ? activeTab.entries[activeTab.currentIndex] : null;

  return (
    <div className="flex h-full flex-col bg-ink">
      <header className="flex h-10 shrink-0 items-center gap-3 border-b border-line px-4 pl-20">
        <span className="text-[13px] font-semibold tracking-[0.18em] text-text">ORBIS</span>
        <span className="text-[11px] text-muted">The web, connected.</span>
        <div className="ml-auto">
          <ValidationBadge record={lastRecord} />
        </div>
      </header>

      <TabStrip
        state={state}
        onSwitch={(id) => void run(() => window.orbis.switchTab(id))}
        onClose={(id) => void run(() => window.orbis.closeTab(id))}
        onNew={() => void run(() => window.orbis.newTab())}
      />

      <Toolbar
        currentUrl={current?.url ?? ''}
        canBack={canBack}
        canForward={canForward}
        isLoading={activeTab?.isLoading ?? false}
        error={error}
        onBack={() => void run(() => window.orbis.back())}
        onForward={() => void run(() => window.orbis.forward())}
        onReload={() => void run(() => window.orbis.reload())}
        onStop={() => void run(() => window.orbis.stop())}
        onNavigate={(url) => void run(() => window.orbis.navigate(url))}
      />

      <div className="flex min-h-0 flex-1">
        <PageArea hasPage={!!current} />
        <Inspector state={state} activeTab={activeTab} />
      </div>
    </div>
  );
}

function humanise(reason: string): string {
  switch (reason) {
    case 'INVALID_URL':
      return "That doesn't look like a web address.";
    case 'NO_PREVIOUS_PAGE':
      return 'No previous page in this tab.';
    case 'NO_FORWARD_PAGE':
      return 'No page ahead in this tab.';
    case 'CANNOT_CLOSE_LAST_TAB':
      return 'The last tab cannot be closed.';
    case 'NO_SUCH_TAB':
      return 'That tab no longer exists.';
    case 'EMPTY_TAB':
      return 'This tab has no page yet.';
    default:
      return reason;
  }
}

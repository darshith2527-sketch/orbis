import { PanelRight } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { BrowserState, LogRecord, PermissionPrompt } from '../shared/types';
import { Sidebar } from './components/Sidebar';
import { TabStrip } from './components/TabStrip';
import { Toolbar } from './components/Toolbar';
import { PageArea } from './components/PageArea';
import { Inspector } from './components/Inspector';
import { IconButton } from './components/ui';
import { StartPage } from './pages/StartPage';
import { HistoryPage } from './pages/HistoryPage';
import { BookmarksPage } from './pages/BookmarksPage';
import { useMediaQuery } from './lib/useMediaQuery';
import { workspaceTabs } from './lib/derive';
import { replayFor } from '../shared/shortcuts';
import { useBookmarks } from './lib/useBookmarks';
import { CommandCenter } from './components/CommandCenter';
import { PermissionBar } from './components/PermissionBar';
import type { Command } from './lib/commands';
import { VisualHistoryPage } from './pages/VisualHistoryPage';
import { TabMapPage } from './pages/TabMapPage';
import { InsightsPage } from './pages/InsightsPage';
import { SettingsPage } from './pages/SettingsPage';
import {
  canBackToOpener,
  canBackToStart,
  canForwardFromStart,
  isInternal,
  type Destination,
} from './lib/destinations';

/**
 * The only stateful component.
 *
 * It mirrors engine state and holds view-local preferences (which destination
 * is showing, whether the rails are open). Every other component is a pure
 * function of props. No navigation state lives in a child — if one held
 * history, the architecture would be broken.
 */
/** Below this window width the sidebar and inspector make room for the page. */
const COMPACT_BELOW = 1180;

export function App() {
  const [state, setState] = useState<BrowserState | null>(null);
  const [lastRecord, setLastRecord] = useState<LogRecord | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [destination, setDestination] = useState<Destination>('start');
  const [sidebarCollapsed, setSidebarCollapsed] = usePref('orbis.sidebarCollapsed', false);
  const [inspectorOpen, setInspectorOpen] = usePref('orbis.inspectorOpen', true);
  // In a narrow window the page needs the room: the sidebar shrinks to icons
  // and the inspector steps aside. Both can still be opened, for as long as the
  // window stays narrow; the saved preferences apply again once it is wide.
  const compact = useMediaQuery(`(max-width: ${COMPACT_BELOW - 1}px)`);
  const [compactSidebarOpen, setCompactSidebarOpen] = useState(false);
  const [compactInspectorOpen, setCompactInspectorOpen] = useState(false);
  const sidebarCollapsedNow = compact ? !compactSidebarOpen : sidebarCollapsed;
  const inspectorOpenNow = compact ? compactInspectorOpen : inspectorOpen;
  const toggleSidebar = () =>
    compact ? setCompactSidebarOpen((v) => !v) : setSidebarCollapsed((v) => !v);
  const toggleInspector = () =>
    compact ? setCompactInspectorOpen((v) => !v) : setInspectorOpen((v) => !v);
  const [commandOpen, setCommandOpen] = useState(false);
  const [prompts, setPrompts] = useState<PermissionPrompt[]>([]);
  const errorTimer = useRef<number | null>(null);
  const { bookmarks, apply: applyBookmarks } = useBookmarks(state);
  // Cmd/Ctrl+D needs the latest toggle, which is built after the early return below.
  const toggleBookmarkRef = useRef<(() => void) | null>(null);
  // Whether Back has anywhere to go, for the Backspace shortcut (set each render).
  const canBackRef = useRef(false);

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
    errorTimer.current = window.setTimeout(() => setError(null), 3000);
  }, []);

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

  // The tab whose first page Back left for the Start page. While that Start
  // page is still on screen, the user stands before the tab's path, so a new
  // visit starts the path over instead of adding to it, as in other browsers.
  const backedToStart = useRef<string | null>(null);
  useEffect(() => {
    if (destination !== 'start') backedToStart.current = null;
  }, [destination]);

  /** Navigating always returns to the web view — that is where the page lands. */
  const navigate = useCallback(
    async (url: string) => {
      const fromStart =
        destination === 'start' &&
        !!activeTab &&
        activeTab.currentIndex === 0 &&
        backedToStart.current === activeTab.id;
      const reply = await run(() => window.orbis.navigate(url, fromStart ? { fromStart } : {}));
      if (reply.ok) {
        backedToStart.current = null;
        setDestination('web');
      }
      return reply;
    },
    [run, destination, activeTab],
  );

  // Back and Forward step between a tab's first page and the Start page it was
  // opened from. That step is interface-only: the engine's history is unchanged.
  // On the first page of a tab a link opened, Back closes it and returns to the
  // tab that opened it, as Safari does.
  const tabs = state?.tabs;
  const goBack = useCallback(() => {
    if (activeTab && tabs && canBackToOpener(activeTab, destination, tabs)) {
      const closing = activeTab.id;
      void run(() => window.orbis.switchTab(activeTab.openerTabId!)).then((r) => {
        if (r.ok) void run(() => window.orbis.closeTab(closing));
      });
      return;
    }
    if (canBackToStart(activeTab, destination, tabs ?? {})) {
      backedToStart.current = activeTab!.id;
      setDestination('start');
      return;
    }
    void run(() => window.orbis.back());
    setDestination('web');
  }, [activeTab, tabs, destination, run]);

  const goForward = useCallback(() => {
    if (canForwardFromStart(activeTab, destination)) {
      setDestination('web');
      return;
    }
    void run(() => window.orbis.forward());
    setDestination('web');
  }, [activeTab, destination, run]);

  // The webpage is a native view, so it cannot be covered by DOM. Showing an
  // internal page means explicitly telling the main process to hide it. A failed
  // load leaves that view blank, so it is hidden then too, uncovering the error
  // panel PageArea draws underneath.
  const loadError = activeTab?.loadError ?? null;
  useEffect(() => {
    // The Command Center is DOM too, so the page is hidden while it is open.
    void window.orbis.setViewSuppressed(isInternal(destination) || !!loadError || commandOpen);
  }, [destination, loadError, commandOpen]);

  // Keyboard shortcuts. Cmd/Ctrl+L lives in the Toolbar, next to the input it
  // focuses.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Shortcuts move between the tabs on screen: the active workspace's.
      const order = state ? workspaceTabs(state) : [];
      const openTab = (id: string | undefined) => {
        if (!id) return;
        void run(() => window.orbis.switchTab(id));
        setDestination('web');
      };
      // Ctrl+Tab / Ctrl+Shift+Tab: the next or previous tab, wrapping round.
      if (e.key === 'Tab' && e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        const at = order.indexOf(state?.activeTabId ?? '');
        const step = e.shiftKey ? -1 : 1;
        if (order.length > 1) openTab(order[(at + step + order.length) % order.length]);
        return;
      }
      // Backspace is Back, as it was in browsers for years, but only when nothing
      // editable has focus: never while typing in a field.
      if (
        e.key === 'Backspace' &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        !e.shiftKey &&
        !isEditable(e.target)
      ) {
        if (canBackRef.current) {
          e.preventDefault();
          goBack();
        }
        return;
      }
      const mod = e.metaKey || e.ctrlKey;
      if (!mod) return;
      const key = e.key.toLowerCase();
      // Cmd/Ctrl+1..8: that tab; 9: the last tab.
      if (/^[1-9]$/.test(key) && !e.shiftKey && !e.altKey) {
        e.preventDefault();
        openTab(key === '9' ? order.at(-1) : order[Number(key) - 1]);
        return;
      }
      if (key === 't') {
        e.preventDefault();
        void run(() => window.orbis.newTab());
        setDestination('start');
      } else if (key === 'w') {
        e.preventDefault();
        if (state?.activeTabId) void run(() => window.orbis.closeTab(state.activeTabId!));
      } else if (key === 'r') {
        e.preventDefault();
        void run(() => window.orbis.reload());
      } else if (key === 'k') {
        e.preventDefault();
        setCommandOpen((o) => !o);
      } else if (key === 'd') {
        e.preventDefault();
        toggleBookmarkRef.current?.();
      } else if (key === '[') {
        e.preventDefault();
        goBack();
      } else if (key === ']') {
        e.preventDefault();
        goForward();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [run, state?.activeTabId, state?.tabOrder, goBack, goForward]);

  // Websites waiting for an answer: read once, then kept current by pushes.
  useEffect(() => {
    void window.orbis.getPermissionPrompts().then(setPrompts);
    return window.orbis.onPermissionPrompts(setPrompts);
  }, []);

  // A shortcut pressed inside a web page arrives from the main process. It is
  // replayed as the key press it was, so the handlers above (and the Toolbar's
  // Cmd/Ctrl+L) treat it exactly like one pressed in the interface.
  useEffect(
    () =>
      window.orbis.onShortcut((key) => {
        window.dispatchEvent(new KeyboardEvent('keydown', replayFor(key)));
      }),
    [],
  );

  if (!state) {
    return (
      <div className="grid h-full place-items-center bg-bg text-tiny text-text-faint">
        Starting ORBIS…
      </div>
    );
  }

  const canBack =
    (!!activeTab && activeTab.currentIndex > 0) ||
    canBackToStart(activeTab, destination, state.tabs) ||
    canBackToOpener(activeTab, destination, state.tabs);
  canBackRef.current = canBack;
  const canForward =
    (!!activeTab &&
      activeTab.currentIndex >= 0 &&
      activeTab.currentIndex < activeTab.entries.length - 1) ||
    canForwardFromStart(activeTab, destination);
  const current =
    activeTab && activeTab.currentIndex >= 0 ? activeTab.entries[activeTab.currentIndex] : null;

  // The star saves the page on screen. On an ORBIS page, or a tab with no page
  // yet, there is nothing to save.
  const savable = destination === 'web' && current ? current : null;
  const savedAs = savable ? bookmarks.find((b) => b.url === savable.url) : undefined;
  const toggleBookmark = () => {
    if (!savable) return;
    const change = savedAs
      ? window.orbis.removeBookmark(savedAs.id)
      : window.orbis.addBookmark(savable.url, savable.title);
    void change.then((p) => {
      applyBookmarks(p);
      if (!p.ok && p.reason) flash(humanise(p.reason));
    });
  };
  toggleBookmarkRef.current = toggleBookmark;

  // A tab's right-click menu. The main process shows it and copies links; the
  // rest is carried out here, where the page on screen is decided.
  const showTabMenu = async (tabId: string) => {
    const choice = await window.orbis.showTabMenu(tabId);
    switch (choice) {
      case 'reload':
        if (tabId !== state.activeTabId) await run(() => window.orbis.switchTab(tabId));
        void run(() => window.orbis.reload());
        setDestination('web');
        return;
      case 'duplicate': {
        const reply = await run(() => window.orbis.duplicateTab(tabId));
        if (reply.ok) setDestination('web');
        return;
      }
      case 'close':
        void run(() => window.orbis.closeTab(tabId));
        return;
      case 'close-others':
        // Other tabs in the same workspace; other workspaces are left alone.
        for (const id of state.tabOrder) {
          if (id === tabId || state.tabs[id]?.workspaceId !== state.tabs[tabId]?.workspaceId)
            continue;
          await run(() => window.orbis.closeTab(id));
        }
        void run(() => window.orbis.switchTab(tabId));
        return;
    }
  };

  const runCommand = (c: Command) => {
    const fx = c.effect;
    switch (fx.type) {
      case 'navigate':
        void navigate(fx.url);
        return;
      case 'switch-tab':
        void run(() => window.orbis.switchTab(fx.tabId));
        setDestination('web');
        return;
      case 'destination':
        setDestination(fx.destination);
        return;
      case 'action':
        switch (fx.action) {
          case 'new-tab':
            void run(() => window.orbis.newTab());
            setDestination('start');
            return;
          case 'reload':
            void run(() => window.orbis.reload());
            return;
          case 'back':
            goBack();
            return;
          case 'forward':
            goForward();
            return;
          case 'toggle-bookmark':
            toggleBookmark();
            return;
          case 'duplicate-tab':
            if (state.activeTabId) {
              void run(() => window.orbis.duplicateTab(state.activeTabId!)).then((r) => {
                if (r.ok) setDestination('web');
              });
            }
            return;
          case 'close-tab':
            if (state.activeTabId) void run(() => window.orbis.closeTab(state.activeTabId!));
            return;
          case 'toggle-sidebar':
            toggleSidebar();
            return;
          case 'toggle-inspector':
            toggleInspector();
            return;
        }
    }
  };

  return (
    <div className="flex h-full bg-bg">
      <Sidebar
        state={state}
        active={destination}
        collapsed={sidebarCollapsedNow}
        onNavigate={setDestination}
        onToggleCollapse={toggleSidebar}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <TabStrip
          state={state}
          clearTrafficLights={sidebarCollapsedNow}
          onSwitch={(id) => {
            void run(() => window.orbis.switchTab(id));
            setDestination('web');
          }}
          onClose={(id) => void run(() => window.orbis.closeTab(id))}
          onMenu={(id) => void showTabMenu(id)}
          onNew={() => {
            void run(() => window.orbis.newTab());
            setDestination('start');
          }}
        />

        <div className="flex items-center gap-1 bg-surface pr-2">
          <div className="min-w-0 flex-1">
            <Toolbar
              currentUrl={current?.url ?? ''}
              canBack={canBack}
              canForward={canForward}
              isLoading={activeTab?.isLoading ?? false}
              loadFailed={!!loadError}
              error={error}
              showingInternalPage={isInternal(destination)}
              bookmarked={savable ? !!savedAs : null}
              onToggleBookmark={toggleBookmark}
              onOpenCommand={() => setCommandOpen(true)}
              onBack={goBack}
              onForward={goForward}
              onReload={() => void run(() => window.orbis.reload())}
              onStop={() => void run(() => window.orbis.stop())}
              onNavigate={(url) => void navigate(url)}
              onNewTab={() => {
                void run(() => window.orbis.newTab());
                setDestination('start');
              }}
            />
          </div>
          <IconButton
            label={inspectorOpenNow ? 'Hide engine inspector' : 'Show engine inspector'}
            active={inspectorOpenNow}
            onClick={toggleInspector}
          >
            <PanelRight size={15} />
          </IconButton>
        </div>

        {/* Only the tab on screen asks; another tab's question waits until it is shown. */}
        {(() => {
          const prompt = prompts.find((p) => p.tabId === state.activeTabId);
          return prompt ? (
            <PermissionBar
              key={prompt.id}
              prompt={prompt}
              onDecide={(allow) => void window.orbis.decidePermission(prompt.id, allow)}
            />
          ) : null;
        })()}

        <div className="flex min-h-0 flex-1">
          <main className="relative flex min-w-0 flex-1 bg-sunken">
            {/* `flex` matters: PageArea sizes itself with flex-1, and in a block
                parent that does nothing — it would collapse to zero height when the
                tab has a page (no DOM content) and report a 0px rect, leaving the
                Chromium view invisible. */}
            {/* PageArea stays mounted so it keeps reporting its bounds; the
                internal page renders over it and the native view is hidden. */}
            <PageArea
              hasPage={!!current}
              loadError={loadError}
              onRetry={() => void run(() => window.orbis.reload())}
              onNavigate={(url) => void navigate(url)}
            />
            {isInternal(destination) && (
              <div className="absolute inset-0 overflow-hidden bg-bg">
                {destination === 'start' && (
                  <StartPage
                    state={state}
                    onNavigate={(u) => void navigate(u)}
                    onGo={setDestination}
                    onOpenCommand={() => setCommandOpen(true)}
                  />
                )}
                {destination === 'history' && (
                  <HistoryPage state={state} onOpen={(u) => void navigate(u)} />
                )}
                {destination === 'bookmarks' && (
                  <BookmarksPage
                    bookmarks={bookmarks}
                    onChanged={applyBookmarks}
                    onOpen={(u) => void navigate(u)}
                  />
                )}
                {destination === 'visual-history' && (
                  <VisualHistoryPage state={state} onOpen={(u) => void navigate(u)} />
                )}
                {destination === 'tab-map' && (
                  <TabMapPage
                    state={state}
                    onSwitch={(id) => {
                      void run(() => window.orbis.switchTab(id));
                      setDestination('web');
                    }}
                  />
                )}
                {destination === 'insights' && <InsightsPage state={state} />}
                {destination === 'settings' && (
                  <SettingsPage
                    state={state}
                    sidebarCollapsed={sidebarCollapsed}
                    inspectorOpen={inspectorOpen}
                    onToggleSidebar={() => setSidebarCollapsed((c) => !c)}
                    onToggleInspector={() => setInspectorOpen((o) => !o)}
                  />
                )}
              </div>
            )}
          </main>

          {commandOpen && (
            <CommandCenter
              state={state}
              bookmarks={bookmarks}
              context={{
                canBack,
                canForward,
                hasPage: !!savable,
                bookmarked: !!savedAs,
                sidebarCollapsed: sidebarCollapsedNow,
                inspectorOpen: inspectorOpenNow,
              }}
              onRun={runCommand}
              onClose={() => setCommandOpen(false)}
            />
          )}

          {inspectorOpenNow && (
            <Inspector
              state={state}
              activeTab={activeTab}
              lastRecord={lastRecord}
              onClose={() => (compact ? setCompactInspectorOpen(false) : setInspectorOpen(false))}
            />
          )}
        </div>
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
    case 'BOOKMARKS_FULL':
      return 'Bookmarks are full. Delete some to save more.';
    case 'INVALID_BOOKMARK':
      return 'Only web pages can be bookmarked.';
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

/**
 * A boolean view preference that survives restarts. Kept in the renderer's
 * localStorage: these are layout choices, not browser state, so they don't
 * belong in the engine or the session file.
 */
function usePref(key: string, fallback: boolean) {
  const [value, setValue] = useState<boolean>(() => {
    const saved = window.localStorage.getItem(key);
    return saved === null ? fallback : saved === 'true';
  });
  useEffect(() => {
    window.localStorage.setItem(key, String(value));
  }, [key, value]);
  return [value, setValue] as const;
}

/** A text field, text area, select or editable region, where Backspace edits. */
function isEditable(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName);
}

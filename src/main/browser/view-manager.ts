import {
  clipboard,
  Menu,
  WebContentsView,
  type BaseWindow,
  type Rectangle,
  type WebContents,
} from 'electron';
import { shortcutFor, type ShortcutKey } from '../../shared/shortcuts';
import { resolveOmniboxInput } from '../../shared/omnibox';
import { pageMenuItems, searchTextOf, type MenuItemOf, type PageMenuAction } from './context-menu';
import type { BrowserEngine } from '../engine/dispatcher';
import type { AbortPlan } from '../engine/intents';
import { CRASH_CODE_PREFIX, type Rect, type SplitLayout } from '../../shared/ipc';

/**
 * Owns one Chromium WebContentsView per tab and keeps Chromium's navigation
 * events flowing into our engine.
 *
 * The division of labour, which is the whole point of the project: Chromium
 * renders pages; our engine owns the history model. Chromium keeps its own
 * internal history and we let it, but we never read it to answer "can I go
 * back?" — that question is answered by our own marker.
 *
 * Verified against Electron 45.6: WebContentsView extends View, is attached via
 * win.contentView.addChildView, positioned with view.setBounds, and exposes
 * webContents.navigationHistory. BrowserView still exists in this version but
 * is the deprecated path and is deliberately not used.
 */

export interface ViewManagerDeps {
  window: BaseWindow;
  engine: BrowserEngine;
  /** Called after any Chromium-driven state change so the UI can re-render. */
  onStateChanged: () => void;
  /** An ORBIS shortcut was pressed while a web page had focus. */
  onShortcut?: (key: ShortcutKey) => void;
  /** A tab's page went away (navigated or closed): its pending questions no longer apply. */
  onPageLeft?: (tabId: string) => void;
  /** A history entry was removed because its page never loaded; forget it as a visit too. */
  onEntryDiscarded?: (entryId: string) => void;
  /** Focus Mode: whether a page may not be opened right now. */
  isBlocked?: (url: string) => boolean;
  /** A page tried to open a blocked site and was stopped. */
  onBlocked?: (url: string) => void;
}

/**
 * Websites keep cookies, storage and cache in their own session, apart from
 * the ORBIS interface's. Clearing site data then signs you out of websites
 * without also resetting ORBIS's own settings, and the interface's storage is
 * out of reach of any page. `persist:` keeps it on disk across restarts.
 */
export const WEB_PARTITION = 'persist:web';

const SECURE_WEB_PREFERENCES = {
  // Web content is untrusted. None of these may be relaxed to make something
  // easier; a browser that renders arbitrary sites with node integration on is
  // a remote code execution hole.
  nodeIntegration: false,
  contextIsolation: true,
  sandbox: true,
  webSecurity: true,
  allowRunningInsecureContent: false,
  experimentalFeatures: false,
  partition: WEB_PARTITION,
} as const;

export class ViewManager {
  private views = new Map<string, WebContentsView>();
  private bounds: Rect = { x: 0, y: 0, width: 0, height: 0 };
  /**
   * When an internal ORBIS page is on screen, every website view is hidden.
   *
   * The webpage is a native view composited over the window, not a DOM node, so
   * it cannot be covered by rendering something on top of it — it has to be
   * told to hide. Without this, opening History would leave the live page
   * showing through where the page content should be.
   */
  private suppressed = false;
  /**
   * Tabs whose view has been told to load something. A tab restored from the
   * last session has history but no Chromium page yet; it is loaded the first
   * time it becomes active, so a restore of many tabs doesn't load them all.
   */
  private loaded = new Set<string>();
  /**
   * Each tab's position in Chromium's own history after its last commit. An
   * in-page address change that doesn't move it forward replaced the entry
   * rather than adding one (see did-navigate-in-page).
   */
  private chromiumIndex = new Map<string, number>();
  /**
   * Split View: two tabs shown side by side, each in its own rectangle. Shown
   * while either of them is the active tab; another tab shows on its own.
   */
  private split: SplitLayout | null = null;

  constructor(private deps: ViewManagerDeps) {}

  /** Create the Chromium view backing a tab, and wire its navigation events. */
  ensureView(tabId: string): WebContentsView {
    const existing = this.views.get(tabId);
    if (existing) return existing;

    const view = new WebContentsView({
      webPreferences: { ...SECURE_WEB_PREFERENCES },
    });
    // White, as in every browser: a page that sets no background of its own
    // (most simple and older sites) assumes white and uses black text. The
    // app's dark chrome colour here made such pages unreadable.
    view.setBackgroundColor('#ffffff');
    this.views.set(tabId, view);
    this.deps.window.contentView.addChildView(view);
    view.setBounds(toRectangle(this.bounds));
    view.setVisible(false);
    this.wire(tabId, view);
    return view;
  }

  private wire(tabId: string, view: WebContentsView): void {
    const wc = view.webContents;
    const { engine, onStateChanged } = this.deps;

    // Focus Mode: a link or a script can't take the page to a blocked site.
    wc.on('will-navigate', (event, url) => {
      if (!this.deps.isBlocked?.(url)) return;
      event.preventDefault();
      this.deps.onBlocked?.(url);
    });

    // In Split View, clicking into a pane makes its tab the active one, so the
    // address bar, Back and Forward follow the pane being used.
    wc.on('focus', () => {
      const s = this.split;
      if (!s || (s.left.tabId !== tabId && s.right.tabId !== tabId)) return;
      if (engine.getState().activeTabId === tabId) return;
      engine.dispatch({ type: 'TAB_SWITCHED', tabId });
      onStateChanged();
    });

    // ORBIS's own shortcuts win over the page's, as in every browser: the page
    // never sees them, and the interface acts on them instead.
    wc.on('before-input-event', (event, input) => {
      // Backspace is Back when nothing editable has focus in the page. The page
      // still receives the key (it can't be held back while we ask), and the
      // check is strict (see BACKSPACE_IS_BACK), so an editor, a canvas app or a
      // game that uses Backspace is never navigated away from.
      if (
        input.type === 'keyDown' &&
        input.key === 'Backspace' &&
        !input.meta &&
        !input.control &&
        !input.alt &&
        !input.shift
      ) {
        // In an isolated world: it sees the page's DOM but not the page's
        // scripts, so a page cannot fake its answer by redefining properties.
        void wc
          .executeJavaScriptInIsolatedWorld(ISOLATED_WORLD, [{ code: BACKSPACE_IS_BACK }], false)
          .then((back: unknown) => {
            if (back === true) this.deps.onShortcut?.('[');
          })
          .catch(() => {});
        return;
      }
      const key = shortcutFor(input, process.platform === 'darwin');
      if (!key) return;
      event.preventDefault();
      this.deps.onShortcut?.(key);
    });

    /**
     * The single most important handler in the application.
     *
     * Chromium reports every committed navigation here, including the ones our
     * own engine caused. If an engine-caused navigation were treated as a fresh
     * user navigation, visit() would run, append an entry and truncate the
     * forward branch — silently destroying the behaviour the project exists to
     * demonstrate. The intent registry is what tells the two apart.
     */
    wc.on('did-navigate', (_e, url) => {
      const before = this.chromiumIndex.get(tabId);
      const now = wc.navigationHistory.getActiveIndex();
      this.chromiumIndex.set(tabId, now);
      this.deps.onPageLeft?.(tabId);
      const claimed = engine.intents.claim(tabId, url);
      if (claimed) {
        // Ours. The engine already recorded the history effect; nothing to do.
        onStateChanged();
        return;
      }
      // A page that loads over itself (location.reload, location.replace, or a
      // site such as YouTube refreshing itself on a first visit) replaced
      // Chromium's entry rather than adding one. Recording it as a visit left a
      // copy of the page behind it, so Back seemed to do nothing.
      const tab = engine.getState().tabs[tabId];
      const current = tab?.entries[tab.currentIndex];
      if (current && (sameAddress(current.url, url) || (before !== undefined && now === before))) {
        if (!sameAddress(current.url, url)) engine.dispatch({ type: 'URL_REPLACED', tabId, url });
        onStateChanged();
        return;
      }
      if (engine.getState().activeTabId !== tabId) return;
      engine.dispatch({ type: 'NAVIGATED', url, navigationType: 'link' });
      onStateChanged();
    });

    // An address change inside one document. Two kinds, told apart by whether
    // Chromium's own history moved forward:
    //  - a new step (an in-page link, a hash change, history.pushState) is a
    //    real navigation, and truncates the forward branch as a link would;
    //  - a replacement (history.replaceState, or a site such as YouTube or
    //    GitHub settling on its own address while it loads) leaves Chromium's
    //    position where it was, and updates the current entry in place.
    //    A page going back by itself (history.back(), as closing a photo
    //    viewer often does) moves Chromium's position back; that is not a
    //    replacement, and overwriting the current entry with it would leave
    //    the earlier page in the path twice. Recording those as visits left invisible copies of the
    //    page behind it, so Back stayed on the same page.
    // An address equal to the current one is never a new step either.
    wc.on('did-navigate-in-page', (_e, url, isMainFrame) => {
      if (!isMainFrame) return;
      const before = this.chromiumIndex.get(tabId);
      const now = wc.navigationHistory.getActiveIndex();
      this.chromiumIndex.set(tabId, now);
      if (engine.intents.claim(tabId, url)) {
        onStateChanged();
        return;
      }
      const tab = engine.getState().tabs[tabId];
      const current = tab?.entries[tab.currentIndex];
      if (current && (sameAddress(current.url, url) || (before !== undefined && now === before))) {
        if (!sameAddress(current.url, url)) {
          engine.dispatch({ type: 'URL_REPLACED', tabId, url });
          onStateChanged();
        }
        return;
      }
      if (engine.getState().activeTabId !== tabId) return;
      engine.dispatch({
        type: 'NAVIGATED',
        url,
        navigationType: 'same-document',
      });
      onStateChanged();
    });

    // A server or client redirect of an in-flight navigation: replace the
    // current entry rather than appending, so no unreachable intermediate URL
    // is left in history.
    //
    // Only an engine-initiated navigation (address bar, Back, Forward, Reload)
    // has an entry yet — the engine records it before issuing the load, and a
    // pending intent marks it in flight. A page-initiated navigation (a link
    // click) has no entry until it commits, so "the current entry" here is the
    // page the user is leaving: replacing it would erase it from history. For
    // those, ignore the redirect; did-navigate records the final URL as a link.
    wc.on('did-redirect-navigation', (_e, url, isInPlace, isMainFrame) => {
      if (!isMainFrame) return;
      if (engine.getState().activeTabId !== tabId) return;
      // The pending load now expects the new URL, so the redirect's own
      // did-navigate is claimed as ours. Moving the expectation rather than
      // adding one leaves nothing stale behind to swallow a later navigation.
      if (!engine.intents.retarget(tabId, url)) return;
      engine.dispatch({ type: 'REDIRECTED', url });
      onStateChanged();
    });

    wc.on('did-fail-load', (_e, errorCode, errorDescription, validatedURL, isMainFrame) => {
      if (!isMainFrame) return;
      // -3 is ERR_ABORTED, which Chromium emits for ordinary cancellations such
      // as a user navigating away mid-load. Not a failure worth logging.
      // But a load the engine started, cancelled before it arrived (Stop, or
      // replaced by another navigation), recorded a history step the screen
      // never showed; that step is undone.
      if (errorCode === -3) {
        const intent = engine.intents.claim(tabId, validatedURL);
        if (intent?.onAbort) this.abort(tabId, intent.onAbort);
        return;
      }
      engine.intents.claim(tabId, validatedURL);
      if (engine.getState().activeTabId !== tabId) return;
      engine.dispatch({
        type: 'NAVIGATION_FAILED',
        url: validatedURL,
        errorCode: `${errorCode} ${errorDescription}`,
      });
      onStateChanged();
    });

    // The page's process died: Chromium crashed, ran out of memory, or the OS
    // killed it. The view is now blank and unresponsive. The active tab shows an
    // explanation with a Reload button; a background tab is simply reloaded the
    // next time it is opened. A normal shutdown ('clean-exit') is not a crash.
    wc.on('render-process-gone', (_e, details) => {
      if (details.reason === 'clean-exit') return;
      this.deps.onPageLeft?.(tabId);
      this.loaded.delete(tabId);
      const state = engine.getState();
      const tab = state.tabs[tabId];
      if (state.activeTabId !== tabId || !tab || tab.currentIndex < 0) return;
      this.loaded.add(tabId); // shown as crashed, not silently reloaded
      engine.dispatch({
        type: 'NAVIGATION_FAILED',
        url: tab.entries[tab.currentIndex].url,
        errorCode: `${CRASH_CODE_PREFIX} ${details.reason}`,
      });
      onStateChanged();
    });

    wc.on('did-stop-loading', () => {
      if (!engine.getState().tabs[tabId]?.isLoading) return; // nothing to clear; keep the log quiet
      engine.dispatch({ type: 'LOAD_STOPPED', tabId });
      onStateChanged();
    });

    wc.on('page-title-updated', (_e, title) => {
      engine.dispatch({ type: 'TITLE_UPDATED', tabId, title });
      onStateChanged();
    });

    // A target=_blank or window.open becomes a real tab of ours, with the
    // opener recorded — this is the data the Tab Relationship Map is built from.
    wc.setWindowOpenHandler(({ url }) => {
      this.openInNewTab(tabId, url, true);
      return { action: 'deny' };
    });

    // The right-click menu. Chromium shows none of its own in an embedded view.
    wc.on('context-menu', (_e, params) => {
      const tab = engine.getState().tabs[tabId];
      const items = pageMenuItems({
        linkURL: params.linkURL,
        srcURL: params.srcURL,
        mediaType: params.mediaType,
        selectionText: params.selectionText,
        isEditable: params.isEditable,
        editFlags: params.editFlags,
        canGoForward: !!tab && tab.currentIndex < tab.entries.length - 1,
      });
      void popupMenu(this.deps.window, items).then((action) => {
        if (action) this.runPageAction(tabId, wc, action, params);
      });
    });
  }

  private runPageAction(
    tabId: string,
    wc: WebContents,
    action: PageMenuAction,
    params: Electron.ContextMenuParams,
  ): void {
    if (wc.isDestroyed()) return;
    switch (action) {
      case 'open-link':
        // In the background, as browsers do: the reader stays on this page.
        return this.openInNewTab(tabId, params.linkURL, false);
      case 'open-image':
        return this.openInNewTab(tabId, params.srcURL, true);
      case 'copy-link':
        void clipboard.writeText(params.linkURL);
        return;
      case 'copy-image-link':
        void clipboard.writeText(params.srcURL);
        return;
      case 'search': {
        const resolved = resolveOmniboxInput(searchTextOf(params.selectionText));
        if (resolved) this.openInNewTab(tabId, resolved.url, true);
        return;
      }
      case 'undo':
        void wc.undo();
        return;
      case 'redo':
        void wc.redo();
        return;
      case 'cut':
        return wc.cut();
      case 'copy':
        return wc.copy();
      case 'paste':
        return wc.paste();
      case 'select-all':
        return wc.selectAll();
      // Through the interface, so Back takes the same steps as the toolbar's
      // (to the Start page, or back to the tab that opened this one).
      case 'back':
        return this.deps.onShortcut?.('[');
      case 'forward':
        return this.deps.onShortcut?.(']');
      case 'reload':
        return this.deps.onShortcut?.('r');
    }
  }

  /** Undo the history step of a load that never arrived. */
  private abort(tabId: string, plan: AbortPlan): void {
    const { record } = this.deps.engine.dispatch({ type: 'NAVIGATION_ABORTED', tabId, ...plan });
    if (record.detail?.removed && record.detail.changed) this.deps.onEntryDiscarded?.(plan.entryId);
    this.deps.onStateChanged();
  }

  /**
   * Open a URL in a new tab opened from `openerTabId`, recording the visit
   * before loading it, exactly as the address bar does. loadInTab marks the
   * load as engine-caused, so its did-navigate is claimed and skipped. A URL
   * the engine refuses (about:blank, javascript:) leaves the tab empty and
   * unloaded rather than loading something history can't hold.
   *
   * A background tab is made active just long enough to record its first
   * visit (the engine records navigations on the active tab), then the opener
   * is made active again.
   */
  openInNewTab(openerTabId: string, url: string, activate: boolean): void {
    const { engine, onStateChanged } = this.deps;
    if (this.deps.isBlocked?.(url)) {
      this.deps.onBlocked?.(url);
      return;
    }
    const { record } = engine.dispatch({
      type: 'TAB_CREATED',
      openerTabId,
      activate: true,
    });
    const newTabId = record.detail?.tabId as string | undefined;
    if (!newTabId) return;
    this.ensureView(newTabId);
    const nav = engine.dispatch({
      type: 'NAVIGATED',
      url,
      navigationType: 'link',
    });
    if (nav.record.outcome === 'OK') {
      const entry = engine.getState().tabs[newTabId].entries.at(-1)!;
      this.loadInTab(newTabId, entry.url, { entryId: entry.id });
    }
    if (!activate && engine.getState().tabs[openerTabId]) {
      engine.dispatch({ type: 'TAB_SWITCHED', tabId: openerTabId });
    }
    this.showActive();
    onStateChanged();
  }

  /**
   * Load a URL in a tab as an engine-caused navigation.
   *
   * The intent is registered *before* the load is issued, so the did-navigate
   * event it produces is recognised as ours rather than recorded again.
   * `onAbort` says how to undo the history step if the load never arrives;
   * without it (a restored tab, a crashed page reloading) there is nothing to
   * undo: the entry is real either way.
   */
  loadInTab(tabId: string, url: string, onAbort?: AbortPlan): void {
    const view = this.ensureView(tabId);
    this.loaded.add(tabId);
    const intent = this.deps.engine.intents.expect(tabId, 'load', url, onAbort);
    void view.webContents.loadURL(url).catch((err: { code?: string }) => {
      // A load that fails for a reason (no such host, refused) also emits
      // did-fail-load, which shows the error and uses up the expectation.
      // A load cancelled before it arrived emits nothing at all: Stop rejects
      // with ERR_FAILED, a load replaced by a newer one with ERR_ABORTED
      // (verified against Electron 45.6). Its expectation is still waiting;
      // it is taken here and its history step undone. Catching also keeps a
      // rejection from taking down the main process.
      if (err?.code !== 'ERR_FAILED' && err?.code !== 'ERR_ABORTED') return;
      const still = this.deps.engine.intents.take(tabId, intent.token);
      if (still?.onAbort) this.abort(tabId, still.onAbort);
    });
  }

  reloadTab(tabId: string): void {
    const view = this.views.get(tabId);
    if (!view) return;
    // A crashed page can't reload itself; loading its address again starts a
    // fresh page process.
    if (view.webContents.isCrashed()) {
      const tab = this.deps.engine.getState().tabs[tabId];
      if (tab && tab.currentIndex >= 0) this.loadInTab(tabId, tab.entries[tab.currentIndex].url);
      return;
    }
    const tab = this.deps.engine.getState().tabs[tabId];
    const url = tab && tab.currentIndex >= 0 ? tab.entries[tab.currentIndex].url : undefined;
    this.deps.engine.intents.expect(tabId, 'reload', url);
    view.webContents.reload();
  }

  stopTab(tabId: string): void {
    this.views.get(tabId)?.webContents.stop();
  }

  destroyView(tabId: string): void {
    const view = this.views.get(tabId);
    if (!view) return;
    this.views.delete(tabId);
    this.loaded.delete(tabId);
    this.chromiumIndex.delete(tabId);
    this.deps.onPageLeft?.(tabId);
    this.deps.engine.intents.clearTab(tabId);
    // After the window's 'closed' event its contentView throws "Object has been
    // destroyed"; an uncaught throw there crashed ORBIS on every quit.
    if (!this.deps.window.isDestroyed()) this.deps.window.contentView.removeChildView(view);
    // Release the renderer process rather than leaking it for the session's
    // lifetime (invariant I10's "closed tabs do not retain live resources").
    if (!view.webContents.isDestroyed()) view.webContents.close();
  }

  /** A tab's page, if one has been loaded in it. */
  contentsOf(tabId: string): WebContents | null {
    const view = this.views.get(tabId);
    if (!view || !this.loaded.has(tabId) || view.webContents.isDestroyed()) return null;
    return view.webContents;
  }

  /** The tab a page belongs to, or null if it is not one of ours. */
  tabIdFor(wc: WebContents): string | null {
    for (const [tabId, view] of this.views) if (view.webContents === wc) return tabId;
    return null;
  }

  setBounds(rect: Rect): void {
    this.bounds = rect;
    this.showActive();
  }

  /** Show two tabs side by side, or one again with null. */
  setSplit(layout: SplitLayout | null): void {
    this.split = layout;
    if (layout) {
      this.ensureView(layout.left.tabId);
      this.ensureView(layout.right.tabId);
    }
    this.showActive();
  }

  /** Hide or show website content wholesale, for internal ORBIS pages. */
  setSuppressed(value: boolean): void {
    this.suppressed = value;
    this.showActive();
  }

  /**
   * Show the active tab's page, and nothing else; in Split View, while one of
   * the pair is active, both of the pair, each in its own rectangle.
   */
  showActive(): void {
    const state = this.deps.engine.getState();
    const activeId = state.activeTabId;
    const s = this.split;
    const splitShown =
      !!s &&
      (activeId === s.left.tabId || activeId === s.right.tabId) &&
      !!state.tabs[s.left.tabId] &&
      !!state.tabs[s.right.tabId];
    const placed = new Map<string, Rect>();
    if (splitShown) {
      placed.set(s!.left.tabId, s!.left.rect);
      placed.set(s!.right.tabId, s!.right.rect);
    } else if (activeId) {
      placed.set(activeId, this.bounds);
    }
    for (const tabId of placed.keys()) {
      // A restored tab shown for the first time is loaded now. Loaded even while
      // an internal page hides it, so it is ready when the user returns to it.
      const tab = state.tabs[tabId];
      if (tab && tab.currentIndex >= 0 && !this.loaded.has(tabId)) {
        this.loadInTab(tabId, tab.entries[tab.currentIndex].url);
      }
    }
    for (const [tabId, view] of this.views.entries()) {
      const tab = state.tabs[tabId];
      const hasPage = !!tab && tab.currentIndex >= 0;
      const rect = placed.get(tabId);
      if (rect) view.setBounds(toRectangle(rect));
      view.setVisible(!this.suppressed && !!rect && hasPage);
    }
  }

  destroyAll(): void {
    for (const tabId of [...this.views.keys()]) this.destroyView(tabId);
  }
}

function toRectangle(r: Rect): Rectangle {
  return {
    x: Math.round(r.x),
    y: Math.round(r.y),
    width: Math.round(r.width),
    height: Math.round(r.height),
  };
}

/**
 * Show a native menu at the pointer and resolve with the chosen item's action,
 * or null if it was dismissed.
 */
export function popupMenu<A extends string>(
  window: BaseWindow,
  items: readonly MenuItemOf<A>[],
): Promise<A | null> {
  return new Promise((resolve) => {
    let chosen: A | null = null;
    const menu = Menu.buildFromTemplate(
      items.map((it) =>
        it === 'separator'
          ? { type: 'separator' as const }
          : {
              label: it.label,
              enabled: it.enabled,
              click: () => (chosen = it.action),
            },
      ),
    );
    // The click handler runs before the menu reports itself closed.
    menu.popup({ window, callback: () => resolve(chosen) });
  });
}

/** The same address, ignoring the trailing-slash difference Chromium and the engine disagree on. */
function sameAddress(a: string, b: string): boolean {
  try {
    return new URL(a).href === new URL(b).href;
  } catch {
    return a === b;
  }
}

/**
 * Run in the page on Backspace: true unless focus is somewhere Backspace may
 * mean something — a field, an editable region, a canvas (games, design
 * tools), an embedded frame or plugin, or a widget that claims the keyboard.
 */
/** A world of ORBIS's own inside each page, apart from the page's scripts. */
const ISOLATED_WORLD = 1001;

const BACKSPACE_IS_BACK = `(() => {
  const el = document.activeElement;
  if (!el || el === document.body || el === document.documentElement) return true;
  if (el.isContentEditable) return false;
  if (/^(INPUT|TEXTAREA|SELECT|CANVAS|IFRAME|FRAME|EMBED|OBJECT|VIDEO|AUDIO)$/.test(el.tagName)) return false;
  const role = el.getAttribute('role');
  return !(role && /^(textbox|searchbox|combobox|application|slider|spinbutton|grid)$/.test(role));
})()`;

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
import { CRASH_CODE_PREFIX, type Rect } from '../../shared/ipc';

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

    // ORBIS's own shortcuts win over the page's, as in every browser: the page
    // never sees them, and the interface acts on them instead.
    wc.on('before-input-event', (event, input) => {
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
      this.deps.onPageLeft?.(tabId);
      const claimed = engine.intents.claim(tabId, url);
      if (claimed) {
        // Ours. The engine already recorded the history effect; nothing to do.
        onStateChanged();
        return;
      }
      if (engine.getState().activeTabId !== tabId) return;
      engine.dispatch({ type: 'NAVIGATED', url, navigationType: 'link' });
      onStateChanged();
    });

    // A hash change or history.pushState inside one document. Treated as a real
    // navigation, which matches pushState semantics, and therefore truncates
    // the forward branch exactly as a link would.
    wc.on('did-navigate-in-page', (_e, url, isMainFrame) => {
      if (!isMainFrame) return;
      if (engine.intents.claim(tabId, url)) {
        onStateChanged();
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
      if (engine.intents.pendingCount(tabId) === 0) return;
      // The redirect's own did-navigate will arrive shortly; claim it as ours so
      // it is not double-counted.
      engine.intents.expect(tabId, 'load', url);
      engine.dispatch({ type: 'REDIRECTED', url });
      onStateChanged();
    });

    wc.on('did-fail-load', (_e, errorCode, errorDescription, validatedURL, isMainFrame) => {
      if (!isMainFrame) return;
      // -3 is ERR_ABORTED, which Chromium emits for ordinary cancellations such
      // as a user navigating away mid-load. Not a failure worth logging.
      if (errorCode === -3) return;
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
      const tab = engine.getState().tabs[newTabId];
      this.loadInTab(newTabId, tab.entries[tab.currentIndex].url);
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
   */
  loadInTab(tabId: string, url: string): void {
    const view = this.ensureView(tabId);
    this.loaded.add(tabId);
    this.deps.engine.intents.expect(tabId, 'load', url);
    void view.webContents.loadURL(url).catch(() => {
      // A rejected loadURL still emits did-fail-load, which is where the
      // failure is handled. Swallowing here only prevents an unhandled
      // rejection from taking down the main process.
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
    this.deps.engine.intents.expect(tabId, 'reload');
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
    this.deps.onPageLeft?.(tabId);
    this.deps.engine.intents.clearTab(tabId);
    // After the window's 'closed' event its contentView throws "Object has been
    // destroyed"; an uncaught throw there crashed ORBIS on every quit.
    if (!this.deps.window.isDestroyed()) this.deps.window.contentView.removeChildView(view);
    // Release the renderer process rather than leaking it for the session's
    // lifetime (invariant I10's "closed tabs do not retain live resources").
    if (!view.webContents.isDestroyed()) view.webContents.close();
  }

  /** The tab a page belongs to, or null if it is not one of ours. */
  tabIdFor(wc: WebContents): string | null {
    for (const [tabId, view] of this.views) if (view.webContents === wc) return tabId;
    return null;
  }

  setBounds(rect: Rect): void {
    this.bounds = rect;
    const r = toRectangle(rect);
    for (const view of this.views.values()) view.setBounds(r);
  }

  /** Hide or show website content wholesale, for internal ORBIS pages. */
  setSuppressed(value: boolean): void {
    this.suppressed = value;
    this.showActive();
  }

  /** Exactly one view is visible: the active tab's, and only if it has a page. */
  showActive(): void {
    const state = this.deps.engine.getState();
    const activeId = state.activeTabId;
    // A restored tab becoming active for the first time. Loaded even while an
    // internal page hides it, so the page is ready when the user returns to it.
    const active = activeId ? state.tabs[activeId] : undefined;
    if (active && active.currentIndex >= 0 && !this.loaded.has(active.id)) {
      this.loadInTab(active.id, active.entries[active.currentIndex].url);
    }
    for (const [tabId, view] of this.views.entries()) {
      const tab = state.tabs[tabId];
      const hasPage = !!tab && tab.currentIndex >= 0;
      view.setVisible(!this.suppressed && tabId === activeId && hasPage);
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

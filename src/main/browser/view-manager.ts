import { WebContentsView, type BaseWindow, type Rectangle } from 'electron';
import type { BrowserEngine } from '../engine/dispatcher';
import type { Rect } from '../../shared/ipc';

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
}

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
} as const;

export class ViewManager {
  private views = new Map<string, WebContentsView>();
  private bounds: Rect = { x: 0, y: 0, width: 0, height: 0 };

  constructor(private deps: ViewManagerDeps) {}

  /** Create the Chromium view backing a tab, and wire its navigation events. */
  ensureView(tabId: string): WebContentsView {
    const existing = this.views.get(tabId);
    if (existing) return existing;

    const view = new WebContentsView({ webPreferences: { ...SECURE_WEB_PREFERENCES } });
    view.setBackgroundColor('#0b0b0f');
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
      engine.dispatch({ type: 'NAVIGATED', url, navigationType: 'same-document' });
      onStateChanged();
    });

    // A server or client redirect of an in-flight navigation: replace the
    // current entry rather than appending, so no unreachable intermediate URL
    // is left in history.
    wc.on('did-redirect-navigation', (_e, url, isInPlace, isMainFrame) => {
      if (!isMainFrame) return;
      if (engine.getState().activeTabId !== tabId) return;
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

    wc.on('page-title-updated', (_e, title) => {
      engine.dispatch({ type: 'TITLE_UPDATED', tabId, title });
      onStateChanged();
    });

    // A target=_blank or window.open becomes a real tab of ours, with the
    // opener recorded — this is the data the Tab Relationship Map is built from.
    wc.setWindowOpenHandler(({ url }) => {
      const { record } = engine.dispatch({ type: 'TAB_CREATED', openerTabId: tabId });
      const newTabId = record.detail?.tabId as string | undefined;
      if (newTabId) {
        this.ensureView(newTabId);
        this.loadInTab(newTabId, url);
        this.showActive();
      }
      onStateChanged();
      return { action: 'deny' };
    });
  }

  /**
   * Load a URL in a tab as an engine-caused navigation.
   *
   * The intent is registered *before* the load is issued, so the did-navigate
   * event it produces is recognised as ours rather than recorded again.
   */
  loadInTab(tabId: string, url: string): void {
    const view = this.ensureView(tabId);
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
    this.deps.engine.intents.clearTab(tabId);
    this.deps.window.contentView.removeChildView(view);
    // Release the renderer process rather than leaking it for the session's
    // lifetime (invariant I10's "closed tabs do not retain live resources").
    view.webContents.close();
  }

  setBounds(rect: Rect): void {
    this.bounds = rect;
    const r = toRectangle(rect);
    for (const view of this.views.values()) view.setBounds(r);
  }

  /** Exactly one view is visible: the active tab's, and only if it has a page. */
  showActive(): void {
    const state = this.deps.engine.getState();
    const activeId = state.activeTabId;
    for (const [tabId, view] of this.views.entries()) {
      const tab = state.tabs[tabId];
      const hasPage = !!tab && tab.currentIndex >= 0;
      view.setVisible(tabId === activeId && hasPage);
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

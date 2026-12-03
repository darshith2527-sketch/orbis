import { contextBridge, ipcRenderer } from 'electron';
import type { ShortcutKey } from '../shared/shortcuts';
import type { PermissionPrompt, SitePermissions, WorkspaceColor } from '../shared/types';
import {
  CHANNELS,
  type BookmarksPayload,
  type ClearDataRequest,
  type CommandReply,
  type HistoryPayload,
  type Rect,
  type StatePayload,
  type TabMenuChoice,
} from '../shared/ipc';

/**
 * The preload bridge.
 *
 * This is the entire surface the renderer can reach. It exposes named functions
 * over a fixed channel list, never `ipcRenderer` itself and never anything from
 * node. A renderer holding this object can ask for the things below and nothing
 * else — it cannot read files, spawn processes, or invoke an
 * arbitrary channel.
 */

const api = {
  getState: (): Promise<StatePayload> => ipcRenderer.invoke(CHANNELS.getState),
  /** Every saved visit, newest first, including closed tabs and past sessions. */
  getHistory: (): Promise<HistoryPayload> => ipcRenderer.invoke(CHANNELS.getHistory),
  /** Forget every visit so far. Open tabs keep their Back and Forward. */
  clearHistory: (): Promise<HistoryPayload> => ipcRenderer.invoke(CHANNELS.clearHistory),
  /** Every bookmark, newest first. */
  getBookmarks: (): Promise<BookmarksPayload> => ipcRenderer.invoke(CHANNELS.getBookmarks),
  /** Save a page. Saving one already bookmarked changes nothing. */
  addBookmark: (url: string, title: string): Promise<BookmarksPayload> =>
    ipcRenderer.invoke(CHANNELS.addBookmark, url, title),
  renameBookmark: (id: string, title: string): Promise<BookmarksPayload> =>
    ipcRenderer.invoke(CHANNELS.renameBookmark, id, title),
  removeBookmark: (id: string): Promise<BookmarksPayload> =>
    ipcRenderer.invoke(CHANNELS.removeBookmark, id),
  /** Websites waiting for an answer about camera, microphone, location or notifications. */
  getPermissionPrompts: (): Promise<PermissionPrompt[]> =>
    ipcRenderer.invoke(CHANNELS.getPermissionPrompts),
  /** Answer a website's request. The answer is remembered for that site. */
  decidePermission: (id: number, allow: boolean): Promise<boolean> =>
    ipcRenderer.invoke(CHANNELS.decidePermission, id, allow),
  /** Every site with a remembered decision. */
  getSitePermissions: (): Promise<SitePermissions[]> =>
    ipcRenderer.invoke(CHANNELS.getSitePermissions),
  /** Forget a site's decisions, so it asks again. */
  resetSitePermissions: (origin: string): Promise<SitePermissions[]> =>
    ipcRenderer.invoke(CHANNELS.resetSitePermissions, origin),
  clearBrowsingData: (req: ClearDataRequest): Promise<{ ok: boolean }> =>
    ipcRenderer.invoke(CHANNELS.clearBrowsingData, req),
  onPermissionPrompts: (handler: (prompts: PermissionPrompt[]) => void): (() => void) => {
    const listener = (_e: unknown, p: PermissionPrompt[]) => handler(p);
    ipcRenderer.on(CHANNELS.permissionPrompts, listener);
    return () => ipcRenderer.removeListener(CHANNELS.permissionPrompts, listener);
  },
  /** `fromStart`: the Start page Back reached is on screen, so the visit starts the tab's path over. */
  navigate: (url: string, opts?: { fromStart?: boolean }): Promise<CommandReply> =>
    ipcRenderer.invoke(CHANNELS.navigate, url, opts),
  back: (): Promise<CommandReply> => ipcRenderer.invoke(CHANNELS.back),
  forward: (): Promise<CommandReply> => ipcRenderer.invoke(CHANNELS.forward),
  reload: (): Promise<CommandReply> => ipcRenderer.invoke(CHANNELS.reload),
  stop: (): Promise<CommandReply> => ipcRenderer.invoke(CHANNELS.stop),
  newTab: (openerTabId?: string): Promise<CommandReply> =>
    ipcRenderer.invoke(CHANNELS.newTab, openerTabId),
  switchTab: (tabId: string): Promise<CommandReply> =>
    ipcRenderer.invoke(CHANNELS.switchTab, tabId),
  closeTab: (tabId: string): Promise<CommandReply> => ipcRenderer.invoke(CHANNELS.closeTab, tabId),
  duplicateTab: (tabId: string): Promise<CommandReply> =>
    ipcRenderer.invoke(CHANNELS.duplicateTab, tabId),
  createWorkspace: (name: string, color?: WorkspaceColor): Promise<CommandReply> =>
    ipcRenderer.invoke(CHANNELS.createWorkspace, name, color),
  switchWorkspace: (workspaceId: string): Promise<CommandReply> =>
    ipcRenderer.invoke(CHANNELS.switchWorkspace, workspaceId),
  renameWorkspace: (
    workspaceId: string,
    name?: string,
    color?: WorkspaceColor,
  ): Promise<CommandReply> =>
    ipcRenderer.invoke(CHANNELS.renameWorkspace, workspaceId, name, color),
  deleteWorkspace: (workspaceId: string): Promise<CommandReply> =>
    ipcRenderer.invoke(CHANNELS.deleteWorkspace, workspaceId),
  showTabMenu: (tabId: string): Promise<TabMenuChoice> =>
    ipcRenderer.invoke(CHANNELS.showTabMenu, tabId),
  setViewBounds: (rect: Rect): Promise<CommandReply> =>
    ipcRenderer.invoke(CHANNELS.setViewBounds, rect),
  setViewSuppressed: (value: boolean): Promise<CommandReply> =>
    ipcRenderer.invoke(CHANNELS.setViewSuppressed, value),

  /** Subscribe to ORBIS shortcuts pressed while a web page had focus. */
  onShortcut: (handler: (key: ShortcutKey) => void): (() => void) => {
    const listener = (_e: unknown, key: ShortcutKey) => handler(key);
    ipcRenderer.on(CHANNELS.shortcut, listener);
    return () => ipcRenderer.removeListener(CHANNELS.shortcut, listener);
  },

  /** Subscribe to state pushes. Returns an unsubscribe function. */
  onStateChanged: (handler: (payload: StatePayload) => void): (() => void) => {
    const listener = (_e: unknown, p: StatePayload) => handler(p);
    ipcRenderer.on(CHANNELS.stateChanged, listener);
    return () => ipcRenderer.removeListener(CHANNELS.stateChanged, listener);
  },
};

export type OrbisApi = typeof api;

contextBridge.exposeInMainWorld('orbis', api);

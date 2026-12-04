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
  type GroupMenuChoice,
  type GroupChange,
  type SplitLayout,
  type SnapshotSummary,
} from '../shared/ipc';
import type { AssistantEvent, AssistantRequest, AssistantStatus } from '../shared/assistant';
import type { AppInfo, Problem } from '../shared/feedback';
import type { UpdateAction, UpdatePrefs, UpdateStatus } from '../shared/updates';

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
  /** Put tabs in a new group (in strip order, starting where the first was). */
  groupTabs: (tabIds: string[], name?: string): Promise<CommandReply> =>
    ipcRenderer.invoke(CHANNELS.groupTabs, tabIds, name),
  /** Rename, recolour, fold or unfold a group. */
  updateGroup: (groupId: string, change: GroupChange): Promise<CommandReply> =>
    ipcRenderer.invoke(CHANNELS.updateGroup, groupId, change),
  /** Move a tab into a group, or out of its group with null. */
  setTabGroup: (tabId: string, groupId: string | null): Promise<CommandReply> =>
    ipcRenderer.invoke(CHANNELS.setTabGroup, tabId, groupId),
  /** Group this workspace's ungrouped tabs by site, where a site has two or more. */
  groupBySite: (): Promise<CommandReply> => ipcRenderer.invoke(CHANNELS.groupBySite),
  showGroupMenu: (groupId: string): Promise<GroupMenuChoice> =>
    ipcRenderer.invoke(CHANNELS.showGroupMenu, groupId),
  setViewBounds: (rect: Rect): Promise<CommandReply> =>
    ipcRenderer.invoke(CHANNELS.setViewBounds, rect),
  /** The ORBIS version and the system it runs on. */
  appInfo: (): Promise<AppInfo> => ipcRenderer.invoke(CHANNELS.appInfo),
  /** Processes that stopped unexpectedly, noted on this computer only. */
  listProblems: (): Promise<Problem[]> => ipcRenderer.invoke(CHANNELS.listProblems),
  clearProblems: (): Promise<Problem[]> => ipcRenderer.invoke(CHANNELS.clearProblems),
  /** Open a pre-filled bug report or feature request in the user's browser. */
  openFeedback: (kind: 'bug' | 'feature'): Promise<void> =>
    ipcRenderer.invoke(CHANNELS.openFeedback, kind),
  /** Research Assistant: whether a key is set, and how it is kept. */
  assistantStatus: (): Promise<AssistantStatus> => ipcRenderer.invoke(CHANNELS.assistantStatus),
  /** Keep an API key. Resolves null if it does not look like one. */
  assistantSetKey: (key: string): Promise<AssistantStatus | null> =>
    ipcRenderer.invoke(CHANNELS.assistantSetKey, key),
  assistantClearKey: (): Promise<AssistantStatus> => ipcRenderer.invoke(CHANNELS.assistantClearKey),
  /** Ask about the open page; the answer arrives through onAssistantEvent. */
  assistantAsk: (req: AssistantRequest): Promise<boolean> =>
    ipcRenderer.invoke(CHANNELS.assistantAsk, req),
  assistantCancel: (requestId: string): Promise<void> =>
    ipcRenderer.invoke(CHANNELS.assistantCancel, requestId),
  onAssistantEvent: (handler: (e: AssistantEvent) => void): (() => void) => {
    const listener = (_e: unknown, ev: AssistantEvent) => handler(ev);
    ipcRenderer.on(CHANNELS.assistantEvent, listener);
    return () => ipcRenderer.removeListener(CHANNELS.assistantEvent, listener);
  },
  /** Session Time Machine: every snapshot, newest first. */
  listSnapshots: (): Promise<SnapshotSummary[]> => ipcRenderer.invoke(CHANNELS.listSnapshots),
  /** Save what is open now as a snapshot. */
  takeSnapshot: (): Promise<SnapshotSummary[]> => ipcRenderer.invoke(CHANNELS.takeSnapshot),
  deleteSnapshot: (id: string): Promise<SnapshotSummary[]> =>
    ipcRenderer.invoke(CHANNELS.deleteSnapshot, id),
  /** Put a snapshot back: beside what is open (`add`) or in its place (`replace`). */
  restoreSnapshot: (id: string, mode: 'add' | 'replace'): Promise<CommandReply> =>
    ipcRenderer.invoke(CHANNELS.restoreSnapshot, id, mode),
  /** Focus Mode: sites to keep closed while a session runs; null when it ends. */
  setFocusBlocks: (sites: string[] | null): Promise<CommandReply> =>
    ipcRenderer.invoke(CHANNELS.setFocusBlocks, sites),
  /** A page tried to open a site Focus Mode is keeping closed. */
  onFocusBlocked: (handler: (url: string) => void): (() => void) => {
    const listener = (_e: unknown, url: string) => handler(url);
    ipcRenderer.on(CHANNELS.focusBlocked, listener);
    return () => ipcRenderer.removeListener(CHANNELS.focusBlocked, listener);
  },
  /** Show two tabs side by side (Split View), or one again with null. */
  setSplitView: (layout: SplitLayout | null): Promise<CommandReply> =>
    ipcRenderer.invoke(CHANNELS.setSplitView, layout),
  /** Ask which tab to show beside the active one. Resolves with its id, or null. */
  showSplitMenu: (): Promise<string | null> => ipcRenderer.invoke(CHANNELS.showSplitMenu),
  /** Updates: the running version, the user's choices and where a check or download stands. */
  updateStatus: (): Promise<UpdateStatus> => ipcRenderer.invoke(CHANNELS.updateStatus),
  updateSetPrefs: (
    change: Partial<Pick<UpdatePrefs, 'autoCheck' | 'channel'>>,
  ): Promise<UpdateStatus> => ipcRenderer.invoke(CHANNELS.updateSetPrefs, change),
  updateAction: (action: UpdateAction): Promise<UpdateStatus> =>
    ipcRenderer.invoke(CHANNELS.updateAction, action),
  onUpdateStatus: (handler: (s: UpdateStatus) => void): (() => void) => {
    const listener = (_e: unknown, s: UpdateStatus) => handler(s);
    ipcRenderer.on(CHANNELS.updateEvent, listener);
    return () => ipcRenderer.removeListener(CHANNELS.updateEvent, listener);
  },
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

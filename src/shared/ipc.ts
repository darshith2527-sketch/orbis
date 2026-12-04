import type {
  Bookmark,
  BrowserState,
  HistoryEntry,
  LogRecord,
  PermissionPrompt,
  SitePermissions,
  WorkspaceColor,
} from './types';
import { WORKSPACE_COLORS } from './types';

/**
 * The IPC contract, plus hand-written runtime validators.
 *
 * Every message crossing the preload boundary is validated in the main process
 * before it reaches the engine. The renderer is trusted code we wrote, but the
 * boundary is the one place a compromised renderer could reach the engine, so
 * it is checked rather than assumed. These are hand-rolled rather than pulled
 * from a schema library: the surface is small, and it keeps the runtime
 * dependency list at React alone.
 */

export const CHANNELS = {
  // renderer -> main, expects a reply
  getState: 'orbis:get-state',
  getHistory: 'orbis:get-history',
  clearHistory: 'orbis:clear-history',
  getBookmarks: 'orbis:get-bookmarks',
  addBookmark: 'orbis:add-bookmark',
  renameBookmark: 'orbis:rename-bookmark',
  removeBookmark: 'orbis:remove-bookmark',
  getPermissionPrompts: 'orbis:get-permission-prompts',
  decidePermission: 'orbis:decide-permission',
  getSitePermissions: 'orbis:get-site-permissions',
  resetSitePermissions: 'orbis:reset-site-permissions',
  clearBrowsingData: 'orbis:clear-browsing-data',
  navigate: 'orbis:navigate',
  back: 'orbis:back',
  forward: 'orbis:forward',
  reload: 'orbis:reload',
  stop: 'orbis:stop',
  newTab: 'orbis:new-tab',
  switchTab: 'orbis:switch-tab',
  closeTab: 'orbis:close-tab',
  duplicateTab: 'orbis:duplicate-tab',
  createWorkspace: 'orbis:create-workspace',
  switchWorkspace: 'orbis:switch-workspace',
  renameWorkspace: 'orbis:rename-workspace',
  deleteWorkspace: 'orbis:delete-workspace',
  showTabMenu: 'orbis:show-tab-menu',
  showGroupMenu: 'orbis:show-group-menu',
  groupTabs: 'orbis:group-tabs',
  updateGroup: 'orbis:update-group',
  setTabGroup: 'orbis:set-tab-group',
  groupBySite: 'orbis:group-by-site',
  setViewBounds: 'orbis:set-view-bounds',
  setViewSuppressed: 'orbis:set-view-suppressed',
  setSplitView: 'orbis:set-split-view',
  setFocusBlocks: 'orbis:set-focus-blocks',
  appInfo: 'orbis:app-info',
  listProblems: 'orbis:list-problems',
  clearProblems: 'orbis:clear-problems',
  openFeedback: 'orbis:open-feedback',
  assistantStatus: 'orbis:assistant-status',
  assistantSetKey: 'orbis:assistant-set-key',
  assistantClearKey: 'orbis:assistant-clear-key',
  assistantAsk: 'orbis:assistant-ask',
  assistantCancel: 'orbis:assistant-cancel',
  listSnapshots: 'orbis:list-snapshots',
  takeSnapshot: 'orbis:take-snapshot',
  restoreSnapshot: 'orbis:restore-snapshot',
  deleteSnapshot: 'orbis:delete-snapshot',
  showSplitMenu: 'orbis:show-split-menu',
  updateStatus: 'orbis:update-status',
  updateSetPrefs: 'orbis:update-set-prefs',
  updateAction: 'orbis:update-action',
  // main -> renderer, broadcast
  stateChanged: 'orbis:state-changed',
  shortcut: 'orbis:shortcut',
  permissionPrompts: 'orbis:permission-prompts',
  focusBlocked: 'orbis:focus-blocked',
  assistantEvent: 'orbis:assistant-event',
  updateEvent: 'orbis:update-event',
} as const;

/**
 * What the user picked in a tab's right-click menu. Copying the link is done
 * in the main process; the rest the interface carries out, since it also
 * decides which page is on screen.
 */
export type TabMenuChoice =
  | 'reload'
  | 'duplicate'
  | 'copy-link'
  | 'close'
  | 'close-others'
  | 'split'
  | null;

/** What the user picked in a group's menu that the interface carries out. */
export type GroupMenuChoice = 'rename' | 'new-tab' | null;

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The visit archive, and the moment before which visits were cleared (0 if never). */
export interface HistoryPayload {
  visits: HistoryEntry[];
  clearedBefore: number;
}

/** Every bookmark, newest first, or why a change was refused. */
export interface BookmarksPayload {
  ok: boolean;
  reason?: string;
  bookmarks: Bookmark[];
}

/** What to delete. Each is independent; at least one must be chosen. */
export interface ClearDataRequest {
  history: boolean;
  /** Cookies and everything sites store: local storage, databases, service workers. Signs you out. */
  siteData: boolean;
  /** Cached copies of pages and images. Only makes sites load slower the next time. */
  cache: boolean;
  bookmarks: boolean;
  permissions: boolean;
}

export type { PermissionPrompt, SitePermissions };

export interface StatePayload {
  state: BrowserState;
  lastRecord: LogRecord | null;
}

/** A command result the renderer can render without throwing. */
export type CommandReply =
  | { ok: true; payload: StatePayload }
  | { ok: false; reason: string; payload: StatePayload };

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const isFiniteNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** A tab id as this app generates them. Rejects path traversal, prototype keys, length abuse. */
export function isTabId(v: unknown): v is string {
  return typeof v === 'string' && /^tab-\d{1,9}$/.test(v);
}

/** A workspace id as this app generates them. */
export function isWorkspaceId(v: unknown): v is string {
  return typeof v === 'string' && /^ws-\d{1,9}$/.test(v);
}

/** A workspace name as typed: the engine trims it and enforces the length. */
/** A tab group id as this app generates them. */
export function isGroupId(v: unknown): v is string {
  return typeof v === 'string' && /^grp-\d{1,9}$/.test(v);
}

/** A list of tab ids, as sent to group tabs. */
export function isTabIdList(v: unknown): v is string[] {
  return Array.isArray(v) && v.length > 0 && v.length <= 500 && v.every(isTabId);
}

/** A group change: any of name, colour, folded. */
export interface GroupChange {
  name?: string;
  color?: WorkspaceColor;
  collapsed?: boolean;
}

export function isGroupChange(v: unknown): v is GroupChange {
  if (!isObj(v)) return false;
  const keys = Object.keys(v);
  if (keys.length === 0 || keys.some((k) => !['name', 'color', 'collapsed'].includes(k)))
    return false;
  if (v.name !== undefined && !isWorkspaceName(v.name)) return false;
  if (v.color !== undefined && !isWorkspaceColor(v.color)) return false;
  if (v.collapsed !== undefined && typeof v.collapsed !== 'boolean') return false;
  return true;
}

export function isWorkspaceName(v: unknown): v is string {
  return typeof v === 'string' && v.length <= 200;
}

export function isWorkspaceColor(v: unknown): v is WorkspaceColor {
  return typeof v === 'string' && (WORKSPACE_COLORS as readonly string[]).includes(v);
}

export function isUrlInput(v: unknown): v is string {
  return typeof v === 'string' && v.length > 0 && v.length <= 2048;
}

export function isRect(v: unknown): v is Rect {
  if (!isObj(v)) return false;
  const { x, y, width, height } = v;
  if (![x, y, width, height].every(isFiniteNum)) return false;
  // Negative or absurd bounds would be a renderer bug; refuse rather than pass
  // them to the compositor.
  return (
    (width as number) >= 0 &&
    (height as number) >= 0 &&
    (width as number) <= 20000 &&
    (height as number) <= 20000
  );
}

/** Split View: which tab shows in each pane, and where. */
export interface SplitLayout {
  left: { tabId: string; rect: Rect };
  right: { tabId: string; rect: Rect };
}

export function isSplitLayout(v: unknown): v is SplitLayout {
  if (!isObj(v) || !isObj(v.left) || !isObj(v.right)) return false;
  return (
    isTabId(v.left.tabId) &&
    isTabId(v.right.tabId) &&
    v.left.tabId !== v.right.tabId &&
    isRect(v.left.rect) &&
    isRect(v.right.rect)
  );
}

/** Why a snapshot was taken. */
export type SnapshotKind = 'auto' | 'manual' | 'on-quit' | 'before-restore' | 'before-update';

/** A snapshot as the Time Machine page lists it. */
export interface SnapshotSummary {
  id: string;
  takenAt: number;
  kind: SnapshotKind;
  workspaces: { name: string; color: WorkspaceColor; tabs: { title: string; url: string }[] }[];
  tabCount: number;
  groupCount: number;
}

export function isSnapshotId(v: unknown): v is string {
  return typeof v === 'string' && /^snap-\d{1,9}$/.test(v);
}

export function isRestoreMode(v: unknown): v is 'add' | 'replace' {
  return v === 'add' || v === 'replace';
}

export function isBool(v: unknown): v is boolean {
  return typeof v === 'boolean';
}

export function isOptionalTabId(v: unknown): v is string | undefined {
  return v === undefined || isTabId(v);
}

export function isBookmarkId(v: unknown): v is string {
  return typeof v === 'string' && /^bm-\d{1,9}$/.test(v);
}

/** A page title as the renderer sends it. Long ones are trimmed by the store. */
export function isTitle(v: unknown): v is string {
  return typeof v === 'string' && v.length <= 2048;
}

export function isClearDataRequest(v: unknown): v is ClearDataRequest {
  if (!isObj(v)) return false;
  const keys: (keyof ClearDataRequest)[] = [
    'history',
    'siteData',
    'cache',
    'bookmarks',
    'permissions',
  ];
  return (
    Object.keys(v).length === keys.length &&
    keys.every((k) => typeof v[k] === 'boolean') &&
    keys.some((k) => v[k] === true)
  );
}

export function isPromptId(v: unknown): v is number {
  return typeof v === 'number' && Number.isInteger(v) && v > 0;
}

/** Starts a tab's load-error code when its page crashed rather than failed to load. */
export const CRASH_CODE_PREFIX = 'CRASHED';

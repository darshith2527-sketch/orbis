import type { Bookmark, BrowserState, HistoryEntry, LogRecord } from './types';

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
  navigate: 'orbis:navigate',
  back: 'orbis:back',
  forward: 'orbis:forward',
  reload: 'orbis:reload',
  stop: 'orbis:stop',
  newTab: 'orbis:new-tab',
  switchTab: 'orbis:switch-tab',
  closeTab: 'orbis:close-tab',
  setViewBounds: 'orbis:set-view-bounds',
  setViewSuppressed: 'orbis:set-view-suppressed',
  // main -> renderer, broadcast
  stateChanged: 'orbis:state-changed',
  shortcut: 'orbis:shortcut',
} as const;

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

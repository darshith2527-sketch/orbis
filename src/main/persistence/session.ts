import { existsSync, readFileSync, renameSync } from 'node:fs';
import { removeQuarantined, writePrivateFile } from './private-file';
import type { BrowserState, Tab } from '../../shared/types';
import { DEFAULT_WORKSPACE_ID } from '../engine/state';
import { validate } from '../engine/validator';

/**
 * Session persistence: the open tabs, each tab's full path and marker, the
 * opener relationships and the id counters, written to one JSON file.
 *
 * Kept outside the engine on purpose. The engine stays a pure state machine;
 * this module only converts its state to and from disk, and refuses anything
 * the validator would reject — a bad file means a fresh start, never a broken
 * engine.
 *
 * Not saved: the action log (a diagnostic of this run, not user data), and
 * per-load flags (`isLoading`, `loadError`) that describe a Chromium load that
 * no longer exists after a restart.
 */

/**
 * 2 added workspaces, 3 added tab groups. Older files are migrated: a
 * version-1 file puts every tab in one "Personal" workspace, and files before
 * version 3 have no groups.
 */
export const SNAPSHOT_VERSION = 3;

export interface SessionSnapshot {
  version: typeof SNAPSHOT_VERSION;
  savedAt: number;
  tabs: Record<string, Tab>;
  tabOrder: string[];
  activeTabId: string | null;
  relationships: BrowserState['relationships'];
  nextTabSeq: number;
  nextEntrySeq: number;
  workspaces: BrowserState['workspaces'];
  workspaceOrder: string[];
  activeWorkspaceId: string;
  nextWorkspaceSeq: number;
  groups: BrowserState['groups'];
  nextGroupSeq: number;
}

export function toSnapshot(state: BrowserState, savedAt: number): SessionSnapshot {
  const tabs: Record<string, Tab> = {};
  for (const [id, tab] of Object.entries(state.tabs)) {
    tabs[id] = {
      ...tab,
      entries: tab.entries.map((e) => ({ ...e })),
      isLoading: false,
      loadError: null,
    };
  }
  return {
    version: SNAPSHOT_VERSION,
    savedAt,
    tabs,
    tabOrder: [...state.tabOrder],
    activeTabId: state.activeTabId,
    relationships: state.relationships.map((r) => ({ ...r })),
    nextTabSeq: state.nextTabSeq,
    nextEntrySeq: state.nextEntrySeq,
    workspaces: structuredClone(state.workspaces),
    workspaceOrder: [...state.workspaceOrder],
    activeWorkspaceId: state.activeWorkspaceId,
    nextWorkspaceSeq: state.nextWorkspaceSeq,
    groups: structuredClone(state.groups),
    nextGroupSeq: state.nextGroupSeq,
  };
}

/**
 * Turn parsed JSON back into an engine state, or null if it can't be trusted.
 *
 * The shape is checked before the validator runs, because the validator
 * assumes the structure exists: `tabs: null` would make it throw rather than
 * report a failure.
 */
export function fromSnapshot(raw: unknown): BrowserState | null {
  if (!isRecord(raw)) return null;
  if (raw.version === 1) raw = migrateV1(raw);
  if (isRecord(raw) && raw.version === 2) raw = { ...raw, version: 3, groups: {}, nextGroupSeq: 1 };
  if (!isRecord(raw) || raw.version !== SNAPSHOT_VERSION) return null;
  const { tabs, tabOrder, activeTabId, relationships, nextTabSeq, nextEntrySeq } = raw;
  if (!isRecord(tabs) || !Array.isArray(tabOrder) || !Array.isArray(relationships)) return null;
  if (!(activeTabId === null || typeof activeTabId === 'string')) return null;
  if (!isPositiveInt(nextTabSeq) || !isPositiveInt(nextEntrySeq)) return null;
  if (!tabOrder.every((id) => typeof id === 'string')) return null;
  for (const tab of Object.values(tabs)) {
    if (!isRecord(tab) || !Array.isArray(tab.entries) || typeof tab.currentIndex !== 'number')
      return null;
    if (typeof tab.id !== 'string' || typeof tab.title !== 'string') return null;
    if (!tab.entries.every(isRecord)) return null;
  }
  if (!relationships.every(isRecord)) return null;
  const { workspaces, workspaceOrder, activeWorkspaceId, nextWorkspaceSeq } = raw;
  if (!isRecord(workspaces) || !Array.isArray(workspaceOrder)) return null;
  if (typeof activeWorkspaceId !== 'string' || !isPositiveInt(nextWorkspaceSeq)) return null;
  if (!workspaceOrder.every((id) => typeof id === 'string')) return null;
  for (const ws of Object.values(workspaces)) {
    if (!isRecord(ws) || typeof ws.id !== 'string' || typeof ws.name !== 'string') return null;
    if (typeof ws.lastActiveTabId !== 'string' || typeof ws.color !== 'string') return null;
  }
  const { groups, nextGroupSeq } = raw;
  if (!isRecord(groups) || !isPositiveInt(nextGroupSeq)) return null;
  for (const g of Object.values(groups)) {
    if (!isRecord(g) || typeof g.id !== 'string' || typeof g.name !== 'string') return null;
    if (typeof g.workspaceId !== 'string' || typeof g.color !== 'string') return null;
    if (typeof g.collapsed !== 'boolean') return null;
  }

  const state: BrowserState = {
    tabs: {},
    tabOrder: tabOrder as string[],
    activeTabId,
    relationships: relationships as unknown as BrowserState['relationships'],
    log: [],
    nextTabSeq,
    nextEntrySeq,
    nextLogSeq: 1,
    workspaces: workspaces as unknown as BrowserState['workspaces'],
    workspaceOrder: workspaceOrder as string[],
    activeWorkspaceId,
    nextWorkspaceSeq,
    groups: groups as unknown as BrowserState['groups'],
    nextGroupSeq,
  };
  for (const [id, tab] of Object.entries(tabs as Record<string, Tab>)) {
    state.tabs[id] = { ...tab, isLoading: false, loadError: null };
  }

  // Counters must stay ahead of every id already in use, or the next tab or
  // entry would collide with a restored one and two histories would merge.
  if (!countersAhead(state)) return null;

  try {
    return validate(state).ok ? state : null;
  } catch {
    return null;
  }
}

/**
 * Bring a version-1 snapshot (no workspaces) up to version 2: every tab goes
 * into one workspace, "Personal", which remembers the tab that was active.
 * Malformed input passes through unchanged and fails the checks that follow.
 */
function migrateV1(raw: Record<string, unknown>): Record<string, unknown> {
  const { tabs, tabOrder, activeTabId } = raw;
  if (!isRecord(tabs) || !Array.isArray(tabOrder)) return raw;
  const wsId = DEFAULT_WORKSPACE_ID;
  const migrated: Record<string, unknown> = {};
  for (const [id, tab] of Object.entries(tabs)) {
    migrated[id] = isRecord(tab) ? { ...tab, workspaceId: wsId } : tab;
  }
  const remembered = typeof activeTabId === 'string' ? activeTabId : tabOrder[0];
  return {
    ...raw,
    // Version 2 exactly, not the current version: each later step still has
    // to run (2 → 3 adds tab groups). Labelling it current skipped that step,
    // and the file was then rejected and the user's open tabs were lost.
    version: 2,
    tabs: migrated,
    workspaces: {
      [wsId]: {
        id: wsId,
        name: 'Personal',
        color: 'violet',
        lastActiveTabId: remembered,
        createdAt: 0,
      },
    },
    workspaceOrder: [wsId],
    activeWorkspaceId: wsId,
    nextWorkspaceSeq: 2,
  };
}

function countersAhead(state: BrowserState): boolean {
  for (const id of Object.keys(state.groups)) {
    const gSeq = seqOf(id, 'grp-');
    if (gSeq !== null && gSeq >= state.nextGroupSeq) return false;
  }
  for (const id of state.workspaceOrder) {
    const wsSeq = seqOf(id, 'ws-');
    if (wsSeq !== null && wsSeq >= state.nextWorkspaceSeq) return false;
  }
  for (const tab of Object.values(state.tabs)) {
    const tabSeq = seqOf(tab.id, 'tab-');
    if (tabSeq !== null && tabSeq >= state.nextTabSeq) return false;
    for (const entry of tab.entries) {
      const entrySeq = seqOf(entry.id, 'entry-');
      if (entrySeq !== null && entrySeq >= state.nextEntrySeq) return false;
    }
  }
  return true;
}

function seqOf(id: string, prefix: string): number | null {
  if (typeof id !== 'string' || !id.startsWith(prefix)) return null;
  const n = Number(id.slice(prefix.length));
  return Number.isInteger(n) ? n : null;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isPositiveInt(v: unknown): v is number {
  return typeof v === 'number' && Number.isInteger(v) && v >= 1;
}

/**
 * Reads and writes the session file.
 *
 * Saves are debounced so a burst of actions (a page load fires several) costs
 * one write, and every write goes to a temp file first and is renamed into
 * place, so a crash mid-write leaves the previous session intact.
 */
export class SessionStore {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private pending: BrowserState | null = null;

  constructor(
    private readonly file: string,
    private readonly now: () => number = Date.now,
    private readonly delayMs = 500,
  ) {}

  /** The saved session, or null for a first run or an unreadable file. */
  load(): BrowserState | null {
    if (!existsSync(this.file)) return null;
    let raw: unknown;
    try {
      raw = JSON.parse(readFileSync(this.file, 'utf8'));
    } catch {
      this.quarantine();
      return null;
    }
    const state = fromSnapshot(raw);
    if (!state) this.quarantine();
    return state;
  }

  /** Queue a save; the latest state wins. */
  schedule(state: BrowserState): void {
    this.pending = state;
    if (this.timer) return;
    this.timer = setTimeout(() => this.flush(), this.delayMs);
  }

  /** Write any queued state now. Called on window close and on quit. */
  flush(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    if (!this.pending) return;
    const state = this.pending;
    this.pending = null;
    this.write(state);
  }

  private write(state: BrowserState): void {
    writePrivateFile(this.file, JSON.stringify(toSnapshot(state, this.now())));
  }

  /** Keep a bad file for inspection instead of overwriting it silently. */
  /** Delete damaged copies kept aside earlier; they hold old tabs' addresses. */
  removeDamagedCopies(): void {
    removeQuarantined(this.file);
  }

  private quarantine(): void {
    try {
      renameSync(this.file, `${this.file}.corrupt-${this.now()}`);
    } catch {
      /* nothing to keep */
    }
  }
}

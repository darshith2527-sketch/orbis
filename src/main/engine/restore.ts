import type { ActionResult, BrowserState, HistoryEntry, Tab } from '../../shared/types';
import type { Clock } from './clock';
import { MAX_WORKSPACE_NAME } from './workspaces';
import { cloneState } from './state';
import { activate } from './tabs';

/**
 * Restoring a Session Time Machine snapshot.
 *
 * A snapshot is a whole saved browsing state: workspaces, their tabs with each
 * tab's full path and position, groups and openers. Restoring never reuses its
 * ids. Every workspace, tab, group and history entry gets a fresh id from the
 * live counters, so a restored tab can't collide with an open one, or with a
 * visit already in history, and two restores of the same snapshot stay apart.
 * Restored entries are marked as copies of the visits they came from, so
 * history and insights don't count them twice.
 *
 * Two ways to restore:
 * - `add` puts the snapshot's workspaces beside the current ones and switches
 *   to them. Nothing open is touched. This is the safe default.
 * - `replace` makes the snapshot the whole session; everything open now is
 *   closed. The main process saves a snapshot of the current session first,
 *   so a replace can itself be undone.
 */
export function restoreSnapshot(
  state: BrowserState,
  params: { snapshot: BrowserState; mode: 'add' | 'replace' },
  clock: Clock,
): ActionResult {
  const snap = params.snapshot;
  if (snap.workspaceOrder.length === 0 || snap.tabOrder.length === 0) {
    return { ok: false, reason: 'INVALID_SNAPSHOT' };
  }

  const next = cloneState(state);
  const now = clock.now();
  const wsId = new Map<string, string>();
  const tabId = new Map<string, string>();
  const groupId = new Map<string, string>();
  const entryId = new Map<string, string>();

  for (const id of snap.workspaceOrder) wsId.set(id, `ws-${next.nextWorkspaceSeq++}`);
  for (const id of snap.tabOrder) tabId.set(id, `tab-${next.nextTabSeq++}`);
  for (const id of Object.keys(snap.groups ?? {})) groupId.set(id, `grp-${next.nextGroupSeq++}`);
  for (const id of snap.tabOrder) {
    for (const e of snap.tabs[id].entries) entryId.set(e.id, `entry-${next.nextEntrySeq++}`);
  }

  const closed = params.mode === 'replace' ? [...state.tabOrder] : [];
  if (params.mode === 'replace') {
    next.tabs = {};
    next.tabOrder = [];
    next.workspaces = {};
    next.workspaceOrder = [];
    next.groups = {};
    next.relationships = [];
  }

  for (const id of snap.workspaceOrder) {
    const ws = snap.workspaces[id];
    const newId = wsId.get(id)!;
    const name =
      params.mode === 'add' ? restoredName(ws.name, next) : ws.name.slice(0, MAX_WORKSPACE_NAME);
    next.workspaces[newId] = {
      id: newId,
      name,
      color: ws.color,
      lastActiveTabId: tabId.get(ws.lastActiveTabId) ?? '',
      createdAt: now,
    };
    next.workspaceOrder.push(newId);
  }

  for (const [id, g] of Object.entries(snap.groups ?? {})) {
    const newId = groupId.get(id)!;
    next.groups[newId] = { ...g, id: newId, workspaceId: wsId.get(g.workspaceId)! };
  }

  for (const id of snap.tabOrder) {
    const t = snap.tabs[id];
    const newId = tabId.get(id)!;
    const entries: HistoryEntry[] = t.entries.map((e) => {
      const copy: HistoryEntry = {
        ...e,
        id: entryId.get(e.id)!,
        tabId: newId,
        copyOf: e.copyOf ?? e.id,
      };
      // Where the visit came from, if that is in the snapshot too; a link to a
      // visit outside it would point at nothing.
      const from = e.fromEntryId ? entryId.get(e.fromEntryId) : undefined;
      if (from) copy.fromEntryId = from;
      else delete copy.fromEntryId;
      return copy;
    });
    const tab: Tab = {
      id: newId,
      title: t.title,
      entries,
      currentIndex: t.currentIndex,
      isLoading: false,
      loadError: null,
      workspaceId: wsId.get(t.workspaceId)!,
      createdAt: now,
    };
    if (t.openerTabId && tabId.has(t.openerTabId)) tab.openerTabId = tabId.get(t.openerTabId);
    if (t.groupId && groupId.has(t.groupId)) tab.groupId = groupId.get(t.groupId);
    next.tabs[newId] = tab;
    next.tabOrder.push(newId);
  }

  for (const r of snap.relationships) {
    if (tabId.has(r.parentTabId) && tabId.has(r.childTabId)) {
      next.relationships.push({
        parentTabId: tabId.get(r.parentTabId)!,
        childTabId: tabId.get(r.childTabId)!,
        createdAt: r.createdAt,
      });
    }
  }

  // Back to where the snapshot was: its active workspace and that workspace's tab.
  const activeWs =
    next.workspaces[wsId.get(snap.activeWorkspaceId) ?? wsId.get(snap.workspaceOrder[0])!];
  activate(next, activeWs.lastActiveTabId);

  return {
    ok: true,
    state: next,
    detail: {
      mode: params.mode,
      workspaceIds: [...wsId.values()],
      tabIds: [...tabId.values()],
      closedTabIds: closed,
    },
  };
}

/** "Thesis" becomes "Thesis (restored)", or "Thesis (restored 2)" if that is taken. */
function restoredName(name: string, state: BrowserState): string {
  const taken = new Set(Object.values(state.workspaces).map((w) => w.name));
  const base = name.slice(0, MAX_WORKSPACE_NAME - 13);
  for (let n = 1; ; n++) {
    const candidate = `${base} (restored${n > 1 ? ` ${n}` : ''})`;
    if (!taken.has(candidate)) return candidate;
  }
}

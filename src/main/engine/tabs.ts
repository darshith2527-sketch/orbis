import type { ActionResult, BrowserState } from '../../shared/types';
import type { Clock } from './clock';
import { cloneState, createTab } from './state';
import { pruneEmptyGroups } from './groups';

/**
 * Tab lifecycle handlers.
 *
 * None of these ever read or write any tab's `entries` or `currentIndex`. That
 * is the whole mechanism of per-tab history independence: histories cannot leak
 * between tabs because no code path outside navigation.ts touches them, and
 * navigation.ts only ever touches the active tab.
 */

export function openTab(
  state: BrowserState,
  params: { openerTabId?: string; activate?: boolean },
  clock: Clock,
): ActionResult {
  // IDs come from a monotonic counter, never from tabOrder.length. After a
  // close, length-based ids collide and silently merge two tabs' histories —
  // the subtlest available bug in this project.
  const id = `tab-${state.nextTabSeq}`;
  const next = cloneState(state);
  const now = clock.now();

  const opener =
    params.openerTabId && next.tabs[params.openerTabId] ? params.openerTabId : undefined;

  // A tab opened from another stays in that tab's workspace; any other new tab
  // opens in the workspace the user is looking at.
  const workspaceId = opener ? next.tabs[opener].workspaceId : next.activeWorkspaceId;
  next.tabs[id] = createTab(id, now, opener, workspaceId);
  next.nextTabSeq += 1;

  if (opener) {
    // A tab opened from a grouped tab joins its group, as in Chrome.
    const openerGroup = next.tabs[opener].groupId;
    if (openerGroup) next.tabs[id].groupId = openerGroup;
    // Insert directly to the right of the opener, as browsers do.
    const at = next.tabOrder.indexOf(opener);
    next.tabOrder.splice(at + 1, 0, id);
    next.relationships.push({ parentTabId: opener, childTabId: id, createdAt: now });
  } else {
    next.tabOrder.push(id);
  }

  if (params.activate !== false) activate(next, id);

  return { ok: true, state: next, detail: { tabId: id, openerTabId: opener ?? null } };
}

export function switchTab(state: BrowserState, params: { tabId: string }): ActionResult {
  if (!state.tabs[params.tabId]) return { ok: false, reason: 'NO_SUCH_TAB' };
  if (state.activeTabId === params.tabId) {
    return { ok: true, state: cloneState(state), detail: { tabId: params.tabId, noop: true } };
  }

  const next = cloneState(state);
  const from = next.activeTabId;
  // Switching to a tab in another workspace (from the Command Center, say)
  // switches to that workspace too: the active tab is always in the active one.
  activate(next, params.tabId);

  return { ok: true, state: next, detail: { from, to: params.tabId } };
}

export function closeTab(state: BrowserState, params: { tabId: string }): ActionResult {
  const tab = state.tabs[params.tabId];
  if (!tab) return { ok: false, reason: 'NO_SUCH_TAB' };
  // A zero-tab state would need its own UI, its own invariants and its own
  // recovery path, for no benefit. So each workspace's last tab is protected,
  // which also protects the last tab overall.
  const siblings = tabsIn(state, tab.workspaceId);
  if (siblings.length === 1) return { ok: false, reason: 'CANNOT_CLOSE_LAST_TAB' };

  const next = cloneState(state);
  const position = siblings.indexOf(params.tabId);

  next.tabOrder.splice(next.tabOrder.indexOf(params.tabId), 1);
  delete next.tabs[params.tabId];

  // Relationship records referencing a closed tab would dangle, so drop them
  // (invariant I10). The surviving tabs' own histories are untouched.
  next.relationships = next.relationships.filter(
    (r) => r.parentTabId !== params.tabId && r.childTabId !== params.tabId,
  );

  // The successor is the neighbour in the same workspace: the tab that slid
  // into this position, else the new last one.
  const remaining = siblings.filter((id) => id !== params.tabId);
  const successor = remaining[Math.min(position, remaining.length - 1)];
  const ws = next.workspaces[tab.workspaceId];
  if (ws.lastActiveTabId === params.tabId) ws.lastActiveTabId = successor;
  if (next.activeTabId === params.tabId) next.activeTabId = successor;
  // A group whose last tab closed goes with it.
  const removedGroups = pruneEmptyGroups(next);

  return {
    ok: true,
    state: next,
    detail: { tabId: params.tabId, successorTabId: next.activeTabId, removedGroups },
  };
}

/**
 * Duplicate a tab: a new tab, right of the original and active, holding a copy
 * of the original's path and standing at the same place on it, so Back and
 * Forward work in the copy exactly as they did in the original.
 *
 * The copy gets fresh entry ids (ids must stay unique across tabs) and marks
 * each entry `copyOf` the visit it copies, so the copies are not counted as new
 * visits. The original tab is not touched. The new tab records the original as
 * its opener, which is what the Tab Relationship Map shows.
 */
export function duplicateTab(
  state: BrowserState,
  params: { tabId: string },
  clock: Clock,
): ActionResult {
  const source = state.tabs[params.tabId];
  if (!source) return { ok: false, reason: 'NO_SUCH_TAB' };

  const id = `tab-${state.nextTabSeq}`;
  const next = cloneState(state);
  const now = clock.now();

  let seq = next.nextEntrySeq;
  const entries = source.entries.map((e) => ({
    ...e,
    id: `entry-${seq++}`,
    tabId: id,
    copyOf: e.copyOf ?? e.id,
  }));

  next.tabs[id] = {
    ...createTab(id, now, source.id, source.workspaceId),
    title: source.title,
    entries,
    currentIndex: source.currentIndex,
    ...(source.groupId ? { groupId: source.groupId } : {}),
  };
  next.nextTabSeq += 1;
  next.nextEntrySeq = seq;
  next.tabOrder.splice(next.tabOrder.indexOf(source.id) + 1, 0, id);
  next.relationships.push({ parentTabId: source.id, childTabId: id, createdAt: now });
  activate(next, id);

  return {
    ok: true,
    state: next,
    detail: { tabId: id, sourceTabId: source.id, entries: entries.length },
  };
}

/** Ids of a workspace's tabs, in strip order. */
export function tabsIn(state: BrowserState, workspaceId: string): string[] {
  return state.tabOrder.filter((id) => state.tabs[id]?.workspaceId === workspaceId);
}

/** Make a tab active, and its workspace with it. Mutates a state already cloned. */
export function activate(next: BrowserState, tabId: string): void {
  const workspaceId = next.tabs[tabId].workspaceId;
  next.activeTabId = tabId;
  next.activeWorkspaceId = workspaceId;
  next.workspaces[workspaceId].lastActiveTabId = tabId;
}

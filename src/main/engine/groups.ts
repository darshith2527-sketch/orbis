import {
  WORKSPACE_COLORS,
  type ActionResult,
  type BrowserState,
  type WorkspaceColor,
} from '../../shared/types';
import type { Clock } from './clock';
import { cloneState } from './state';
import { tabsIn } from './tabs';

/**
 * Tab groups.
 *
 * A group is a named, coloured run of tabs inside one workspace, which the tab
 * strip can fold away. Like the tab and workspace handlers, nothing here reads
 * or writes any tab's `entries` or `currentIndex`: grouping only changes which
 * group a tab is in and where it sits in the strip, never its history.
 *
 * The rules the validator holds them to (I12): every group lives in one
 * workspace and holds at least one tab of it, and a group's tabs sit next to
 * each other in that workspace's strip. So adding a tab to a group moves it to
 * the group's end, taking one out moves it just past the group, and a group
 * whose last tab leaves disappears.
 */

export const MAX_GROUP_NAME = 40;

/** A group name: trimmed, single-spaced, at most 40 characters. Empty is allowed, as in Chrome. */
export function cleanGroupName(raw: string): string | null {
  const name = raw.replace(/\s+/g, ' ').trim();
  return name.length <= MAX_GROUP_NAME ? name : null;
}

/** The colour least used by the workspace's groups, so neighbours are told apart. */
function nextGroupColor(state: BrowserState, workspaceId: string): WorkspaceColor {
  const used = new Map<WorkspaceColor, number>();
  for (const g of Object.values(state.groups)) {
    if (g.workspaceId === workspaceId) used.set(g.color, (used.get(g.color) ?? 0) + 1);
  }
  const fewest = Math.min(...WORKSPACE_COLORS.map((c) => used.get(c) ?? 0));
  return WORKSPACE_COLORS.find((c) => (used.get(c) ?? 0) === fewest)!;
}

/** Ids of a group's tabs, in strip order. */
export function tabsInGroup(state: BrowserState, groupId: string): string[] {
  return state.tabOrder.filter((id) => state.tabs[id]?.groupId === groupId);
}

/** Drop groups left with no tabs. Mutates a state already cloned. */
export function pruneEmptyGroups(next: BrowserState): string[] {
  const held = new Set(Object.values(next.tabs).map((t) => t.groupId));
  const gone: string[] = [];
  for (const id of Object.keys(next.groups)) {
    if (!held.has(id)) {
      delete next.groups[id];
      gone.push(id);
    }
  }
  return gone;
}

/** Move a tab in the global order so it sits directly after `afterId`. Mutates. */
function placeAfter(next: BrowserState, tabId: string, afterId: string): void {
  if (tabId === afterId) return;
  next.tabOrder.splice(next.tabOrder.indexOf(tabId), 1);
  next.tabOrder.splice(next.tabOrder.indexOf(afterId) + 1, 0, tabId);
}

/**
 * Take a tab out of its group without breaking the group's run: a tab from the
 * middle of a group moves to just past the group's last tab. Mutates.
 */
function leaveGroup(next: BrowserState, tabId: string): void {
  const groupId = next.tabs[tabId].groupId;
  if (!groupId) return;
  const members = tabsInGroup(next, groupId);
  delete next.tabs[tabId].groupId;
  const last = members[members.length - 1];
  if (last !== tabId) placeAfter(next, tabId, last);
}

/**
 * Group some tabs of one workspace. Their run starts where the first of them
 * was. Tabs taken from other groups leave those groups; a group left empty is
 * removed.
 */
export function createGroup(
  state: BrowserState,
  params: { tabIds: string[]; name?: string; color?: WorkspaceColor },
  clock: Clock,
): ActionResult {
  const ids = [...new Set(params.tabIds)];
  if (ids.length === 0 || ids.some((id) => !state.tabs[id])) {
    return { ok: false, reason: 'NO_SUCH_TAB' };
  }
  const workspaceId = state.tabs[ids[0]].workspaceId;
  if (ids.some((id) => state.tabs[id].workspaceId !== workspaceId)) {
    return { ok: false, reason: 'NO_SUCH_TAB' };
  }
  const name = cleanGroupName(params.name ?? '');
  if (name === null) return { ok: false, reason: 'INVALID_NAME' };
  if (params.color !== undefined && !WORKSPACE_COLORS.includes(params.color)) {
    return { ok: false, reason: 'INVALID_NAME' };
  }

  const next = cloneState(state);
  const groupId = `grp-${next.nextGroupSeq}`;
  next.nextGroupSeq += 1;

  // In strip order, so the group reads left to right as the tabs did.
  const members = next.tabOrder.filter((id) => ids.includes(id));
  for (const id of members) leaveGroup(next, id);

  // Anchor the run at the first member's position, then gather the rest after it.
  const anchor = next.tabOrder.filter((id) => members.includes(id))[0];
  let previous = anchor;
  for (const id of members) {
    if (id === anchor) continue;
    placeAfter(next, id, previous);
    previous = id;
  }
  // If the anchor sat inside another group's run, step out past it.
  const order = tabsIn(next, workspaceId);
  const before = order[order.indexOf(anchor) - 1];
  const beforeGroup = before ? next.tabs[before].groupId : undefined;
  const after = order[order.indexOf(previous) + 1];
  if (beforeGroup && after && next.tabs[after].groupId === beforeGroup) {
    const host = tabsInGroup(next, beforeGroup);
    const hostLast = host[host.length - 1];
    let at = hostLast;
    for (const id of members) {
      placeAfter(next, id, at);
      at = id;
    }
  }

  next.groups[groupId] = {
    id: groupId,
    name,
    color: params.color ?? nextGroupColor(state, workspaceId),
    collapsed: false,
    workspaceId,
    createdAt: clock.now(),
  };
  for (const id of members) next.tabs[id].groupId = groupId;
  const removed = pruneEmptyGroups(next);

  return { ok: true, state: next, detail: { groupId, tabIds: members, removedGroups: removed } };
}

/** Rename, recolour, fold or unfold a group. */
export function updateGroup(
  state: BrowserState,
  params: { groupId: string; name?: string; color?: WorkspaceColor; collapsed?: boolean },
): ActionResult {
  if (!state.groups[params.groupId]) return { ok: false, reason: 'NO_SUCH_GROUP' };
  const next = cloneState(state);
  const g = next.groups[params.groupId];
  if (params.name !== undefined) {
    const name = cleanGroupName(params.name);
    if (name === null) return { ok: false, reason: 'INVALID_NAME' };
    g.name = name;
  }
  if (params.color !== undefined) {
    if (!WORKSPACE_COLORS.includes(params.color)) return { ok: false, reason: 'INVALID_NAME' };
    g.color = params.color;
  }
  if (params.collapsed !== undefined) g.collapsed = params.collapsed;
  return {
    ok: true,
    state: next,
    detail: { groupId: g.id, name: g.name, color: g.color, collapsed: g.collapsed },
  };
}

/**
 * Put a tab in a group (at the group's end), or take it out (`groupId: null`,
 * to just past its group). The group must be in the tab's workspace.
 */
export function setTabGroup(
  state: BrowserState,
  params: { tabId: string; groupId: string | null },
): ActionResult {
  const tab = state.tabs[params.tabId];
  if (!tab) return { ok: false, reason: 'NO_SUCH_TAB' };
  if (params.groupId !== null) {
    const g = state.groups[params.groupId];
    if (!g) return { ok: false, reason: 'NO_SUCH_GROUP' };
    if (g.workspaceId !== tab.workspaceId) return { ok: false, reason: 'NO_SUCH_GROUP' };
  }
  if ((tab.groupId ?? null) === params.groupId) {
    return { ok: true, state: cloneState(state), detail: { tabId: tab.id, noop: true } };
  }

  const next = cloneState(state);
  const from = tab.groupId ?? null;
  leaveGroup(next, tab.id);
  if (params.groupId !== null) {
    const members = tabsInGroup(next, params.groupId);
    placeAfter(next, tab.id, members[members.length - 1]);
    next.tabs[tab.id].groupId = params.groupId;
    // Joining a folded group unfolds it, so the tab doesn't vanish from view.
    next.groups[params.groupId].collapsed = false;
  }
  const removed = pruneEmptyGroups(next);
  return {
    ok: true,
    state: next,
    detail: { tabId: tab.id, from, to: params.groupId, removedGroups: removed },
  };
}

/** Remove a group, keeping its tabs where they are. */
export function ungroup(state: BrowserState, params: { groupId: string }): ActionResult {
  if (!state.groups[params.groupId]) return { ok: false, reason: 'NO_SUCH_GROUP' };
  const next = cloneState(state);
  const members = tabsInGroup(next, params.groupId);
  for (const id of members) delete next.tabs[id].groupId;
  delete next.groups[params.groupId];
  return { ok: true, state: next, detail: { groupId: params.groupId, tabIds: members } };
}

/**
 * Close a group and every tab in it. Refused if that would close the
 * workspace's last tab: a workspace always keeps one (I11).
 */
export function closeGroup(state: BrowserState, params: { groupId: string }): ActionResult {
  const g = state.groups[params.groupId];
  if (!g) return { ok: false, reason: 'NO_SUCH_GROUP' };
  const members = tabsInGroup(state, g.id);
  const siblings = tabsIn(state, g.workspaceId);
  const remaining = siblings.filter((id) => !members.includes(id));
  if (remaining.length === 0) return { ok: false, reason: 'CANNOT_CLOSE_LAST_TAB' };

  const next = cloneState(state);
  const gone = new Set(members);
  for (const id of members) delete next.tabs[id];
  next.tabOrder = next.tabOrder.filter((id) => !gone.has(id));
  next.relationships = next.relationships.filter(
    (r) => !gone.has(r.parentTabId) && !gone.has(r.childTabId),
  );
  delete next.groups[g.id];

  // The neighbour that slid into the group's place, else the new last tab.
  const firstAt = siblings.indexOf(members[0]);
  const successor = remaining[Math.min(firstAt, remaining.length - 1)];
  const ws = next.workspaces[g.workspaceId];
  if (gone.has(ws.lastActiveTabId)) ws.lastActiveTabId = successor;
  if (next.activeTabId && gone.has(next.activeTabId)) next.activeTabId = successor;

  return {
    ok: true,
    state: next,
    detail: { groupId: g.id, closedTabIds: members, successorTabId: next.activeTabId },
  };
}

/** The site a tab is on, for grouping by site: the host without a leading www. */
export function siteOf(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    return u.hostname.replace(/^www\./, '');
  } catch {
    return null;
  }
}

/**
 * Smart grouping: in the active workspace, every site with two or more
 * ungrouped tabs becomes a group named after the site. Tabs already in a group
 * are left alone; the user's own grouping wins.
 */
export function groupBySite(state: BrowserState, clock: Clock): ActionResult {
  const bySite = new Map<string, string[]>();
  for (const id of tabsIn(state, state.activeWorkspaceId)) {
    const tab = state.tabs[id];
    if (tab.groupId || tab.currentIndex < 0) continue;
    const site = siteOf(tab.entries[tab.currentIndex].url);
    if (!site) continue;
    bySite.set(site, [...(bySite.get(site) ?? []), id]);
  }
  let current = state;
  const created: string[] = [];
  for (const [site, ids] of bySite) {
    if (ids.length < 2) continue;
    const r = createGroup(current, { tabIds: ids, name: site.slice(0, MAX_GROUP_NAME) }, clock);
    if (!r.ok) return r;
    current = r.state;
    created.push(r.detail!.groupId as string);
  }
  return {
    ok: true,
    state: current === state ? cloneState(state) : current,
    detail: { createdGroups: created, noop: created.length === 0 },
  };
}

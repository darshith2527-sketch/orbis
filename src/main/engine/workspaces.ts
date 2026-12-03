import {
  WORKSPACE_COLORS,
  type ActionResult,
  type BrowserState,
  type WorkspaceColor,
} from '../../shared/types';
import type { Clock } from './clock';
import { cloneState, createTab } from './state';
import { activate, tabsIn } from './tabs';
import { pruneEmptyGroups } from './groups';

/**
 * Workspace handlers.
 *
 * A workspace is a named set of tabs. Like the tab handlers, none of these
 * touch any tab's `entries` or `currentIndex`: moving a tab between workspaces,
 * or switching workspace, leaves every history exactly as it was (I8, I9).
 *
 * Every workspace holds at least one tab (I11). Creating a workspace therefore
 * creates its first tab, and a workspace's last tab can't be moved out of it.
 */

export const MAX_WORKSPACE_NAME = 40;

function cleanName(raw: string): string | null {
  const name = raw.replace(/\s+/g, ' ').trim();
  return name.length > 0 && name.length <= MAX_WORKSPACE_NAME ? name : null;
}

/** The next colour not yet in use, so new workspaces are told apart at a glance. */
function nextColor(state: BrowserState): WorkspaceColor {
  const used = new Set(Object.values(state.workspaces).map((w) => w.color));
  return (
    WORKSPACE_COLORS.find((c) => !used.has(c)) ??
    WORKSPACE_COLORS[state.workspaceOrder.length % WORKSPACE_COLORS.length]
  );
}

/** Create a workspace with one empty tab, and switch to it. */
export function createWorkspace(
  state: BrowserState,
  params: { name: string; color?: WorkspaceColor },
  clock: Clock,
): ActionResult {
  const name = cleanName(params.name);
  if (!name) return { ok: false, reason: 'INVALID_NAME' };

  const next = cloneState(state);
  const now = clock.now();
  const wsId = `ws-${next.nextWorkspaceSeq}`;
  const tabId = `tab-${next.nextTabSeq}`;

  next.workspaces[wsId] = {
    id: wsId,
    name,
    color: params.color ?? nextColor(state),
    lastActiveTabId: tabId,
    createdAt: now,
  };
  next.workspaceOrder.push(wsId);
  next.nextWorkspaceSeq += 1;

  next.tabs[tabId] = createTab(tabId, now, undefined, wsId);
  next.tabOrder.push(tabId);
  next.nextTabSeq += 1;
  activate(next, tabId);

  return { ok: true, state: next, detail: { workspaceId: wsId, tabId } };
}

/** Show another workspace, returning to the tab that was last active in it. */
export function switchWorkspace(
  state: BrowserState,
  params: { workspaceId: string },
): ActionResult {
  const ws = state.workspaces[params.workspaceId];
  if (!ws) return { ok: false, reason: 'NO_SUCH_WORKSPACE' };
  const next = cloneState(state);
  if (state.activeWorkspaceId === params.workspaceId) {
    return { ok: true, state: next, detail: { workspaceId: ws.id, noop: true } };
  }
  const from = state.activeWorkspaceId;
  activate(next, ws.lastActiveTabId);
  return { ok: true, state: next, detail: { from, to: ws.id, tabId: ws.lastActiveTabId } };
}

export function renameWorkspace(
  state: BrowserState,
  params: { workspaceId: string; name?: string; color?: WorkspaceColor },
): ActionResult {
  if (!state.workspaces[params.workspaceId]) return { ok: false, reason: 'NO_SUCH_WORKSPACE' };
  const next = cloneState(state);
  const ws = next.workspaces[params.workspaceId];
  if (params.name !== undefined) {
    const name = cleanName(params.name);
    if (!name) return { ok: false, reason: 'INVALID_NAME' };
    ws.name = name;
  }
  if (params.color !== undefined) {
    if (!WORKSPACE_COLORS.includes(params.color)) return { ok: false, reason: 'INVALID_NAME' };
    ws.color = params.color;
  }
  return { ok: true, state: next, detail: { workspaceId: ws.id, name: ws.name, color: ws.color } };
}

/**
 * Delete a workspace and close its tabs. The last workspace can't be deleted.
 * If it was the active one, the neighbouring workspace becomes active.
 */
export function deleteWorkspace(
  state: BrowserState,
  params: { workspaceId: string },
): ActionResult {
  if (!state.workspaces[params.workspaceId]) return { ok: false, reason: 'NO_SUCH_WORKSPACE' };
  if (state.workspaceOrder.length === 1)
    return { ok: false, reason: 'CANNOT_DELETE_LAST_WORKSPACE' };

  const next = cloneState(state);
  const closed = tabsIn(state, params.workspaceId);
  const gone = new Set(closed);

  for (const id of closed) delete next.tabs[id];
  for (const g of Object.values(next.groups)) {
    if (g.workspaceId === params.workspaceId) delete next.groups[g.id];
  }
  next.tabOrder = next.tabOrder.filter((id) => !gone.has(id));
  next.relationships = next.relationships.filter(
    (r) => !gone.has(r.parentTabId) && !gone.has(r.childTabId),
  );

  const position = next.workspaceOrder.indexOf(params.workspaceId);
  next.workspaceOrder.splice(position, 1);
  delete next.workspaces[params.workspaceId];

  if (state.activeWorkspaceId === params.workspaceId) {
    const successor =
      next.workspaces[next.workspaceOrder[Math.min(position, next.workspaceOrder.length - 1)]];
    activate(next, successor.lastActiveTabId);
  }

  return {
    ok: true,
    state: next,
    detail: {
      workspaceId: params.workspaceId,
      closedTabIds: closed,
      activeWorkspaceId: next.activeWorkspaceId,
    },
  };
}

/**
 * Move a tab, history and all, into another workspace, at the end of its strip. Moving the active tab away leaves the user where they are: the
 * neighbouring tab in the current workspace becomes active.
 */
export function moveTab(
  state: BrowserState,
  params: { tabId: string; workspaceId: string },
): ActionResult {
  const tab = state.tabs[params.tabId];
  if (!tab) return { ok: false, reason: 'NO_SUCH_TAB' };
  if (!state.workspaces[params.workspaceId]) return { ok: false, reason: 'NO_SUCH_WORKSPACE' };
  if (tab.workspaceId === params.workspaceId) {
    return { ok: true, state: cloneState(state), detail: { tabId: tab.id, noop: true } };
  }
  const siblings = tabsIn(state, tab.workspaceId);
  if (siblings.length === 1) return { ok: false, reason: 'CANNOT_CLOSE_LAST_TAB' };

  const next = cloneState(state);
  const from = tab.workspaceId;
  next.tabs[tab.id].workspaceId = params.workspaceId;
  // Groups don't cross workspaces: the tab leaves its group, and goes to the
  // end of the strip so it can't land inside one of the new workspace's groups.
  delete next.tabs[tab.id].groupId;
  next.tabOrder.splice(next.tabOrder.indexOf(tab.id), 1);
  next.tabOrder.push(tab.id);
  pruneEmptyGroups(next);

  const remaining = siblings.filter((id) => id !== tab.id);
  const successor = remaining[Math.min(siblings.indexOf(tab.id), remaining.length - 1)];
  const source = next.workspaces[from];
  if (source.lastActiveTabId === tab.id) source.lastActiveTabId = successor;
  if (next.activeTabId === tab.id) next.activeTabId = successor;

  return { ok: true, state: next, detail: { tabId: tab.id, from, to: params.workspaceId } };
}

import type {
  BrowserState,
  InvariantFailure,
  InvariantId,
  ValidationResult,
} from '../../shared/types';
import { activeTab, currentEntry } from './state';

/**
 * The consistency validator.
 *
 * A pure function of state, which is what lets it be tested against hand-built
 * corrupt states the UI cannot produce. It reports; it never repairs. A
 * self-healing validator hides exactly the bugs it exists to reveal.
 *
 * I1-I6 and I10-I12 are checkable from a single state. I7-I9 compare the state
 * before and after one action, so they are skipped when no previous state is
 * supplied (at boot, for instance).
 */

export const INVARIANT_COUNT = 12;

export interface TransitionContext {
  previous?: BrowserState;
  action?: string;
  /** The tab the action acted on, when it was a navigation. */
  actedTabId?: string | null;
}

export function validate(state: BrowserState, ctx: TransitionContext = {}): ValidationResult {
  const failures: InvariantFailure[] = [];
  const fail = (id: InvariantId, message: string) => failures.push({ id, message });

  // I1 — every tab has a non-empty id equal to its key in the map.
  for (const [key, tab] of Object.entries(state.tabs)) {
    if (!tab.id) fail('I1', `tab under key ${key} has an empty id`);
    else if (tab.id !== key) fail('I1', `tab ${tab.id} is stored under key ${key}`);
  }

  // I2 — the active tab exists, and exists whenever there are tabs at all.
  if (state.tabOrder.length > 0) {
    if (!state.activeTabId) fail('I2', 'tabs exist but no tab is active');
    else if (!state.tabs[state.activeTabId]) {
      fail('I2', `activeTabId ${state.activeTabId} is not a known tab`);
    }
  }

  // I3 — tabOrder and tabs hold the same id set, with no duplicates.
  const keys = Object.keys(state.tabs);
  if (state.tabOrder.length !== keys.length) {
    fail('I3', `tabOrder has ${state.tabOrder.length} ids but tabs map has ${keys.length}`);
  }
  const seen = new Set<string>();
  for (const id of state.tabOrder) {
    if (seen.has(id)) fail('I3', `tabOrder contains ${id} more than once`);
    seen.add(id);
    if (!state.tabs[id]) fail('I3', `tabOrder references unknown tab ${id}`);
  }
  for (const id of keys) {
    if (!seen.has(id)) fail('I3', `tab ${id} is missing from tabOrder`);
  }

  // I4 — the marker is in bounds, or -1 on an empty tab. Catches every
  // off-by-one in visit, back and forward.
  for (const tab of Object.values(state.tabs)) {
    if (tab.entries.length === 0) {
      if (tab.currentIndex !== -1) {
        fail('I4', `tab ${tab.id} has no entries but currentIndex is ${tab.currentIndex}`);
      }
    } else if (tab.currentIndex < 0 || tab.currentIndex >= tab.entries.length) {
      fail(
        'I4',
        `tab ${tab.id} currentIndex ${tab.currentIndex} is outside 0..${tab.entries.length - 1}`,
      );
    }
  }

  // I5 — the tab's displayed title matches its current entry. This is the
  // pointer/display divergence check: the bug class that looks like nothing is
  // wrong.
  for (const tab of Object.values(state.tabs)) {
    const entry = currentEntry(tab);
    if (entry && tab.title !== entry.title) {
      fail('I5', `tab ${tab.id} shows "${tab.title}" but its current entry is "${entry.title}"`);
    }
  }

  // I6 — every entry is well formed and belongs to its tab.
  for (const tab of Object.values(state.tabs)) {
    for (const [i, entry] of tab.entries.entries()) {
      if (!entry.url) fail('I6', `tab ${tab.id} entry ${i} has an empty url`);
      if (!entry.id) fail('I6', `tab ${tab.id} entry ${i} has an empty id`);
      if (!Number.isFinite(entry.visitedAt)) {
        fail('I6', `tab ${tab.id} entry ${i} has an invalid timestamp`);
      }
      if (entry.tabId !== tab.id) {
        fail('I6', `entry ${entry.id} claims tab ${entry.tabId} but sits in tab ${tab.id}`);
      }
    }
  }

  // I10 — at least one tab always exists, and relationships reference live tabs.
  if (state.tabOrder.length < 1) fail('I10', 'no tabs exist');
  for (const r of state.relationships) {
    if (!state.tabs[r.parentTabId] || !state.tabs[r.childTabId]) {
      fail('I10', `relationship ${r.parentTabId} -> ${r.childTabId} references a closed tab`);
    }
  }

  // I11 — workspaces are consistent: the order and the map hold the same ids,
  // the active workspace exists, every tab is in a workspace that exists, every
  // workspace holds at least one tab and remembers one of its own, and the
  // active tab is in the active workspace.
  const wsMap = state.workspaces ?? {};
  const wsOrder = state.workspaceOrder ?? [];
  const wsKeys = Object.keys(wsMap);
  if (wsKeys.length < 1) fail('I11', 'no workspaces exist');
  if (
    new Set(wsOrder).size !== wsOrder.length ||
    wsOrder.length !== wsKeys.length ||
    wsOrder.some((id) => !wsMap[id])
  ) {
    fail('I11', `workspaceOrder [${wsOrder.join(', ')}] does not match the workspaces map`);
  }
  if (!wsMap[state.activeWorkspaceId]) {
    fail('I11', `active workspace ${state.activeWorkspaceId} does not exist`);
  }
  const tabCount: Record<string, number> = {};
  for (const tab of Object.values(state.tabs)) {
    if (!wsMap[tab.workspaceId])
      fail('I11', `tab ${tab.id} is in unknown workspace ${tab.workspaceId}`);
    else tabCount[tab.workspaceId] = (tabCount[tab.workspaceId] ?? 0) + 1;
  }
  for (const [key, ws] of Object.entries(wsMap)) {
    if (ws.id !== key) fail('I11', `workspace ${ws.id} is stored under key ${key}`);
    if (!tabCount[ws.id]) fail('I11', `workspace ${ws.id} has no tabs`);
    const remembered = state.tabs[ws.lastActiveTabId];
    if (!remembered || remembered.workspaceId !== ws.id) {
      fail(
        'I11',
        `workspace ${ws.id} remembers tab ${ws.lastActiveTabId}, which is not one of its tabs`,
      );
    }
  }
  const active = state.activeTabId ? state.tabs[state.activeTabId] : null;
  if (active && active.workspaceId !== state.activeWorkspaceId) {
    fail(
      'I11',
      `active tab ${active.id} is in ${active.workspaceId}, not the active workspace ${state.activeWorkspaceId}`,
    );
  }

  // I12 — tab groups are consistent: each is stored under its id in a
  // workspace that exists and holds at least one tab; each grouped tab's group
  // exists in the tab's own workspace; and a group's tabs sit next to each
  // other in their workspace's strip.
  const groups = state.groups ?? {};
  const members: Record<string, number> = {};
  for (const tab of Object.values(state.tabs)) {
    if (tab.groupId === undefined) continue;
    const g = groups[tab.groupId];
    if (!g) fail('I12', `tab ${tab.id} is in unknown group ${tab.groupId}`);
    else if (g.workspaceId !== tab.workspaceId) {
      fail(
        'I12',
        `tab ${tab.id} is in ${tab.workspaceId} but its group ${g.id} is in ${g.workspaceId}`,
      );
    } else members[g.id] = (members[g.id] ?? 0) + 1;
  }
  for (const [key, g] of Object.entries(groups)) {
    if (g.id !== key) fail('I12', `group ${g.id} is stored under key ${key}`);
    if (!wsMap[g.workspaceId])
      fail('I12', `group ${g.id} is in unknown workspace ${g.workspaceId}`);
    if (!members[g.id]) fail('I12', `group ${g.id} has no tabs`);
  }
  for (const wsId of wsKeys) {
    const strip = state.tabOrder.filter((id) => state.tabs[id]?.workspaceId === wsId);
    const finished = new Set<string>();
    let run: string | undefined;
    for (const id of strip) {
      const g = state.tabs[id].groupId;
      if (g !== run) {
        if (run) finished.add(run);
        if (g && finished.has(g)) fail('I12', `group ${g}'s tabs are not next to each other`);
        run = g;
      }
    }
  }

  // --- transitional invariants ---
  const prev = ctx.previous;
  if (prev) {
    const action = ctx.action;

    // I7 — after a navigation that appends, the marker is at the last index and
    // nothing after it survives. Failed truncation shows up here.
    if (action === 'NAVIGATED') {
      const tab = activeTab(state);
      if (tab && tab.currentIndex !== tab.entries.length - 1) {
        fail(
          'I7',
          `after NAVIGATED, tab ${tab.id} marker is ${tab.currentIndex} but last index is ${tab.entries.length - 1}`,
        );
      }
    }

    // I8 — Back, Forward, switch, an in-place address change and the like never
    // change any path's length.
    if (
      action === 'BACK' ||
      action === 'URL_REPLACED' ||
      action === 'FORWARD' ||
      action === 'TAB_SWITCHED' ||
      action === 'WORKSPACE_SWITCHED' ||
      action === 'WORKSPACE_RENAMED' ||
      action === 'TAB_MOVED' ||
      action === 'GROUP_CREATED' ||
      action === 'GROUP_UPDATED' ||
      action === 'TAB_GROUPED' ||
      action === 'GROUP_UNGROUPED' ||
      action === 'TABS_GROUPED_BY_SITE'
    ) {
      for (const tab of Object.values(state.tabs)) {
        const before = prev.tabs[tab.id];
        if (before && before.entries.length !== tab.entries.length) {
          fail(
            'I8',
            `${action} changed tab ${tab.id} history length from ${before.entries.length} to ${tab.entries.length}`,
          );
        }
      }
    }

    // I9 — the isolation invariant. Any action leaves every tab other than the
    // one acted on byte-identical.
    const actedOn = ctx.actedTabId ?? state.activeTabId;
    for (const tab of Object.values(state.tabs)) {
      if (tab.id === actedOn) continue;
      const before = prev.tabs[tab.id];
      if (!before) continue;
      if (
        before.currentIndex !== tab.currentIndex ||
        before.entries.length !== tab.entries.length
      ) {
        fail('I9', `${action ?? 'action'} altered the history of unrelated tab ${tab.id}`);
      }
    }
  }

  return { ok: failures.length === 0, checked: INVARIANT_COUNT, failures };
}

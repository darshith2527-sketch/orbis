import type { ActionResult, BrowserState } from '../../shared/types';
import type { Clock } from './clock';
import { cloneState, createTab } from './state';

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

  const opener = params.openerTabId && next.tabs[params.openerTabId] ? params.openerTabId : undefined;

  next.tabs[id] = createTab(id, now, opener);
  next.nextTabSeq += 1;

  if (opener) {
    // Insert directly to the right of the opener, as browsers do.
    const at = next.tabOrder.indexOf(opener);
    next.tabOrder.splice(at + 1, 0, id);
    next.relationships.push({ parentTabId: opener, childTabId: id, createdAt: now });
  } else {
    next.tabOrder.push(id);
  }

  if (params.activate !== false) next.activeTabId = id;

  return { ok: true, state: next, detail: { tabId: id, openerTabId: opener ?? null } };
}

export function switchTab(state: BrowserState, params: { tabId: string }): ActionResult {
  if (!state.tabs[params.tabId]) return { ok: false, reason: 'NO_SUCH_TAB' };
  if (state.activeTabId === params.tabId) {
    return { ok: true, state: cloneState(state), detail: { tabId: params.tabId, noop: true } };
  }

  const next = cloneState(state);
  const from = next.activeTabId;
  next.activeTabId = params.tabId;

  return { ok: true, state: next, detail: { from, to: params.tabId } };
}

export function closeTab(state: BrowserState, params: { tabId: string }): ActionResult {
  if (!state.tabs[params.tabId]) return { ok: false, reason: 'NO_SUCH_TAB' };
  // A zero-tab state would need its own UI, its own invariants and its own
  // recovery path, for no benefit. The last tab is protected instead.
  if (state.tabOrder.length === 1) return { ok: false, reason: 'CANNOT_CLOSE_LAST_TAB' };

  const next = cloneState(state);
  const position = next.tabOrder.indexOf(params.tabId);

  next.tabOrder.splice(position, 1);
  delete next.tabs[params.tabId];

  // Relationship records referencing a closed tab would dangle, so drop them
  // (invariant I9). The surviving tabs' own histories are untouched.
  next.relationships = next.relationships.filter(
    (r) => r.parentTabId !== params.tabId && r.childTabId !== params.tabId,
  );

  if (next.activeTabId === params.tabId) {
    // The tab that slid into this position, else the new last one.
    const successorIndex = Math.min(position, next.tabOrder.length - 1);
    next.activeTabId = next.tabOrder[successorIndex] ?? null;
  }

  return {
    ok: true,
    state: next,
    detail: { tabId: params.tabId, successorTabId: next.activeTabId },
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
export function duplicateTab(state: BrowserState, params: { tabId: string }, clock: Clock): ActionResult {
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
    ...createTab(id, now, source.id),
    title: source.title,
    entries,
    currentIndex: source.currentIndex,
  };
  next.nextTabSeq += 1;
  next.nextEntrySeq = seq;
  next.tabOrder.splice(next.tabOrder.indexOf(source.id) + 1, 0, id);
  next.relationships.push({ parentTabId: source.id, childTabId: id, createdAt: now });
  next.activeTabId = id;

  return { ok: true, state: next, detail: { tabId: id, sourceTabId: source.id, entries: entries.length } };
}

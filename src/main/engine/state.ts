import type { BrowserState, StateSummary, Tab } from '../../shared/types';
import type { Clock } from './clock';

export function createTab(
  id: string,
  createdAt: number,
  openerTabId: string | undefined,
  workspaceId: string,
): Tab {
  return {
    id,
    title: 'New Tab',
    entries: [],
    currentIndex: -1,
    isLoading: false,
    openerTabId,
    workspaceId,
    createdAt,
  };
}

/** A fresh state with one default tab, so the zero-tab state never exists. */
/** The workspace every profile starts with, and the one older sessions migrate into. */
export const DEFAULT_WORKSPACE_ID = 'ws-1';

export function createInitialState(clock: Clock): BrowserState {
  const id = 'tab-1';
  const now = clock.now();
  return {
    tabs: { [id]: createTab(id, now, undefined, DEFAULT_WORKSPACE_ID) },
    tabOrder: [id],
    activeTabId: id,
    workspaces: {
      [DEFAULT_WORKSPACE_ID]: {
        id: DEFAULT_WORKSPACE_ID,
        name: 'Personal',
        color: 'violet',
        lastActiveTabId: id,
        createdAt: now,
      },
    },
    workspaceOrder: [DEFAULT_WORKSPACE_ID],
    activeWorkspaceId: DEFAULT_WORKSPACE_ID,
    nextWorkspaceSeq: 2,
    groups: {},
    nextGroupSeq: 1,
    relationships: [],
    log: [],
    nextTabSeq: 2,
    nextEntrySeq: 1,
    nextLogSeq: 1,
  };
}

export function activeTab(state: BrowserState): Tab | null {
  if (!state.activeTabId) return null;
  return state.tabs[state.activeTabId] ?? null;
}

export function currentEntry(tab: Tab) {
  if (tab.currentIndex < 0 || tab.currentIndex >= tab.entries.length) return null;
  return tab.entries[tab.currentIndex];
}

export function canGoBack(tab: Tab | null): boolean {
  return !!tab && tab.currentIndex > 0;
}

export function canGoForward(tab: Tab | null): boolean {
  return !!tab && tab.currentIndex >= 0 && tab.currentIndex < tab.entries.length - 1;
}

export function summarise(state: BrowserState): StateSummary {
  const tab = activeTab(state);
  return {
    activeTabId: state.activeTabId,
    tabCount: state.tabOrder.length,
    currentIndex: tab ? tab.currentIndex : -1,
    historyLength: tab ? tab.entries.length : 0,
  };
}

/**
 * Structured clone of the whole state.
 *
 * The dispatcher needs a candidate state to validate *before* it becomes the
 * live one, and an untouched copy to roll back to. Handlers are pure, but they
 * build new states from parts of the old one, so a deep copy is what guarantees
 * a refused or invalid action leaves absolutely nothing behind.
 */
export function cloneState(state: BrowserState): BrowserState {
  return structuredClone(state);
}

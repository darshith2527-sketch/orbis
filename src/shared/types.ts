/**
 * ORBIS — shared domain types.
 *
 * These types are the contract between the main-process engine, the preload
 * bridge and the React renderer. Nothing here imports Electron or React, so the
 * engine can be unit-tested as pure logic.
 */

/**
 * Where a navigation came from. This distinction is the core of Chromium
 * synchronisation: the history effect of a navigation depends entirely on its
 * origin, not just its URL.
 */
export type NavigationType =
  | 'address-bar'    // user typed a URL and submitted
  | 'link'           // user clicked a link inside the page
  | 'redirect'       // server or client redirected an in-flight navigation
  | 'reload'         // page reloaded, same entry
  | 'history'        // caused by our own Back/Forward
  | 'same-document'  // hash change or history.pushState within one document
  | 'restore';       // rehydrated from a session snapshot

/** A feature a website has to ask for. */
export type PermissionKind = 'camera' | 'microphone' | 'location' | 'notifications';
export type PermissionDecision = 'allow' | 'block';

/** The decisions remembered for one website. */
export interface SitePermissions {
  origin: string;
  decisions: Partial<Record<PermissionKind, PermissionDecision>>;
}

/** A website waiting for the user to allow or block a feature. */
export interface PermissionPrompt {
  id: number;
  tabId: string;
  origin: string;
  kinds: PermissionKind[];
}

/** A page the user saved. One per address. */
export interface Bookmark {
  id: string;
  url: string;
  title: string;
  createdAt: number;
}

/** One visited page in one tab's path. */
export interface HistoryEntry {
  id: string;
  tabId: string;
  url: string;
  title: string;
  visitedAt: number;
  navigationType: NavigationType;
  /**
   * Set on an entry copied into a duplicated tab: the id of the visit it copies.
   * A copy is not a new visit, so history and insights skip it.
   */
  copyOf?: string;
}

/**
 * One tab: an ordered path plus a marker saying where on that path we stand.
 *
 * `currentIndex === -1` means the tab has no current page yet. The sentinel is
 * deliberate: forcing a blank home page as entry zero would make an empty tab
 * indistinguishable from a tab that has visited one page, and would make Back
 * on a fresh tab look legal.
 */
export interface Tab {
  id: string;
  title: string;
  entries: HistoryEntry[];
  currentIndex: number;
  isLoading: boolean;
  /** The last load failure, cleared by the tab's next navigation. Absent on old states. */
  loadError?: LoadError | null;
  /** The tab this one was opened from. Feeds the Tab Relationship Map. */
  openerTabId?: string;
  createdAt: number;
}

/** Why the current page is blank: Chromium could not load it. */
export interface LoadError {
  url: string;
  /** Chromium's code and description, e.g. "-102 ERR_CONNECTION_REFUSED". */
  code: string | null;
}

/** A recorded parent-child relationship between two tabs. */
export interface TabRelationship {
  parentTabId: string;
  childTabId: string;
  createdAt: number;
}

export type ActionType =
  | 'INIT'
  | 'NAVIGATED'
  | 'BACK'
  | 'FORWARD'
  | 'RELOADED'
  | 'NAVIGATION_FAILED'
  | 'TAB_CREATED'
  | 'TAB_SWITCHED'
  | 'TAB_CLOSED'
  | 'TAB_DUPLICATED'
  | 'NAVIGATION_ABORTED'
  | 'TITLE_UPDATED'
  | 'LOAD_STOPPED';

export type Outcome = 'OK' | 'REFUSED' | 'ROLLED_BACK';

/** A compact before/after summary. Full state snapshots would leak memory. */
export interface StateSummary {
  activeTabId: string | null;
  tabCount: number;
  currentIndex: number;
  historyLength: number;
}

export interface LogRecord {
  seq: number;
  timestamp: number;
  action: ActionType;
  tabId: string | null;
  params: Record<string, unknown>;
  outcome: Outcome;
  reason?: ReasonCode;
  before: StateSummary;
  after: StateSummary;
  detail?: Record<string, unknown>;
  validation: ValidationResult;
}

export type ReasonCode =
  | 'INVALID_URL'
  | 'NO_PREVIOUS_PAGE'
  | 'NO_FORWARD_PAGE'
  | 'NO_SUCH_TAB'
  | 'NO_ACTIVE_TAB'
  | 'EMPTY_TAB'
  | 'CANNOT_CLOSE_LAST_TAB';

export type InvariantId =
  | 'I1' | 'I2' | 'I3' | 'I4' | 'I5'
  | 'I6' | 'I7' | 'I8' | 'I9' | 'I10';

export interface InvariantFailure {
  id: InvariantId;
  message: string;
}

export interface ValidationResult {
  ok: boolean;
  checked: number;
  failures: InvariantFailure[];
}

/** The whole application-owned browser state. Plain JSON, deliberately. */
export interface BrowserState {
  tabs: Record<string, Tab>;
  /** Left-to-right order in the tab strip. */
  tabOrder: string[];
  activeTabId: string | null;
  relationships: TabRelationship[];
  log: LogRecord[];
  nextTabSeq: number;
  nextEntrySeq: number;
  nextLogSeq: number;
}

export type ActionResult =
  | { ok: true; state: BrowserState; detail?: Record<string, unknown> }
  | { ok: false; reason: ReasonCode };

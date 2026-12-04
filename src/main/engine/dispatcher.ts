import type {
  ActionResult,
  ActionType,
  BrowserState,
  HistoryEntry,
  LogRecord,
  NavigationType,
  WorkspaceColor,
  ReasonCode,
} from '../../shared/types';
import { systemClock, type Clock } from './clock';
import { createInitialState, summarise } from './state';
import { validate } from './validator';
import { IntentRegistry } from './intents';
import * as nav from './navigation';
import * as tabsOps from './tabs';
import * as wsOps from './workspaces';
import * as groupOps from './groups';
import { restoreSnapshot } from './restore';

/**
 * The dispatcher: the only way state changes.
 *
 * Every action follows the same envelope — snapshot, handle, validate, log,
 * commit or roll back. Because this is the single call site, "log every action"
 * and "validate after every action" are structural guarantees rather than
 * things each handler has to remember.
 */

export type Action =
  | { type: 'NAVIGATED'; url: string; navigationType?: NavigationType; fromStart?: boolean }
  | { type: 'REDIRECTED'; url: string }
  | { type: 'URL_REPLACED'; tabId: string; url: string }
  | { type: 'BACK' }
  | { type: 'FORWARD' }
  | { type: 'RELOADED' }
  | { type: 'NAVIGATION_FAILED'; url: string; errorCode?: string | number }
  | { type: 'TITLE_UPDATED'; tabId: string; title: string }
  | { type: 'LOAD_STOPPED'; tabId: string }
  | { type: 'TAB_CREATED'; openerTabId?: string; activate?: boolean }
  | { type: 'TAB_SWITCHED'; tabId: string }
  | { type: 'TAB_CLOSED'; tabId: string }
  | { type: 'TAB_DUPLICATED'; tabId: string }
  | { type: 'WORKSPACE_CREATED'; name: string; color?: WorkspaceColor }
  | { type: 'WORKSPACE_SWITCHED'; workspaceId: string }
  | { type: 'WORKSPACE_RENAMED'; workspaceId: string; name?: string; color?: WorkspaceColor }
  | { type: 'WORKSPACE_DELETED'; workspaceId: string }
  | { type: 'TAB_MOVED'; tabId: string; workspaceId: string }
  | { type: 'GROUP_CREATED'; tabIds: string[]; name?: string; color?: WorkspaceColor }
  | {
      type: 'GROUP_UPDATED';
      groupId: string;
      name?: string;
      color?: WorkspaceColor;
      collapsed?: boolean;
    }
  | { type: 'TAB_GROUPED'; tabId: string; groupId: string | null }
  | { type: 'GROUP_UNGROUPED'; groupId: string }
  | { type: 'GROUP_CLOSED'; groupId: string }
  | { type: 'TABS_GROUPED_BY_SITE' }
  | { type: 'SESSION_RESTORED'; snapshot: BrowserState; mode: 'add' | 'replace' }
  | {
      type: 'NAVIGATION_ABORTED';
      tabId: string;
      entryId: string;
      returnToEntryId?: string;
      restoreForward?: HistoryEntry[];
    };

export interface DispatchOutcome {
  state: BrowserState;
  record: LogRecord;
}

/** Actions whose log entry uses a different name than the action itself. */
function logName(action: Action): ActionType {
  switch (action.type) {
    case 'REDIRECTED':
      return 'NAVIGATED';
    default:
      return action.type as ActionType;
  }
}

/**
 * Newest log records kept in the state. The log is a diagnostic of this run:
 * the interface shows the latest record, and the count of all actions comes
 * from nextLogSeq. Unbounded, it grew with every action and was sent whole to
 * the interface on every change (455 KB after 400 page loads, measured).
 */
export const LOG_CAP = 200;

function actedTabOf(state: BrowserState, action: Action): string | null {
  switch (action.type) {
    case 'TAB_SWITCHED':
    case 'TAB_CLOSED':
    case 'TITLE_UPDATED':
    case 'LOAD_STOPPED':
    case 'NAVIGATION_ABORTED':
    case 'TAB_MOVED':
    case 'URL_REPLACED':
    case 'TAB_GROUPED':
      return action.tabId;
    case 'TAB_CREATED':
    case 'TAB_DUPLICATED':
    case 'WORKSPACE_CREATED':
      return null;
    default:
      return state.activeTabId;
  }
}

export class BrowserEngine {
  private state: BrowserState;
  readonly intents: IntentRegistry;

  constructor(
    private clock: Clock = systemClock,
    initial?: BrowserState,
  ) {
    this.state = initial ?? createInitialState(clock);
    this.intents = new IntentRegistry(clock);
    // Boot check: a state we did not build ourselves gets validated before use.
    const validation = validate(this.state);
    this.state.log.push({
      seq: this.state.nextLogSeq,
      timestamp: clock.now(),
      action: 'INIT',
      tabId: this.state.activeTabId,
      params: {},
      outcome: validation.ok ? 'OK' : 'ROLLED_BACK',
      before: summarise(this.state),
      after: summarise(this.state),
      validation,
    });
    this.state.nextLogSeq += 1;
  }

  getState(): BrowserState {
    return this.state;
  }

  dispatch(action: Action): DispatchOutcome {
    const before = this.state;
    const beforeSummary = summarise(before);

    const result = this.run(before, action);

    const candidate = result.ok ? result.state : before;
    const actedTabId = actedTabOf(before, action);
    const validation = validate(candidate, {
      previous: before,
      action: logName(action),
      actedTabId:
        result.ok &&
        (action.type === 'TAB_CREATED' ||
          action.type === 'TAB_DUPLICATED' ||
          action.type === 'WORKSPACE_CREATED')
          ? ((result.detail?.tabId as string | undefined) ?? null)
          : actedTabId,
    });

    let outcome: 'OK' | 'REFUSED' | 'ROLLED_BACK';
    let committed: BrowserState;

    if (!result.ok) {
      outcome = 'REFUSED';
      committed = before;
    } else if (!validation.ok) {
      // Report and roll back rather than ship a state the validator rejected.
      outcome = 'ROLLED_BACK';
      committed = before;
    } else {
      outcome = 'OK';
      committed = candidate;
    }

    const record: LogRecord = {
      seq: committed.nextLogSeq,
      timestamp: this.clock.now(),
      action: logName(action),
      tabId: actedTabId,
      params: paramsOf(action),
      outcome,
      reason: result.ok ? undefined : (result.reason as ReasonCode),
      before: beforeSummary,
      after: summarise(committed),
      detail: result.ok ? result.detail : undefined,
      validation,
    };

    committed.log = [...committed.log.slice(-(LOG_CAP - 1)), record];
    committed.nextLogSeq = record.seq + 1;
    this.state = committed;

    if (action.type === 'TAB_CLOSED' && outcome === 'OK') {
      this.intents.clearTab(action.tabId);
    }
    if (
      (action.type === 'WORKSPACE_DELETED' ||
        action.type === 'GROUP_CLOSED' ||
        action.type === 'SESSION_RESTORED') &&
      outcome === 'OK'
    ) {
      for (const id of (record.detail?.closedTabIds as string[]) ?? []) this.intents.clearTab(id);
    }

    return { state: committed, record };
  }

  private run(state: BrowserState, action: Action): ActionResult {
    switch (action.type) {
      case 'NAVIGATED':
        return nav.visit(
          state,
          { url: action.url, navigationType: action.navigationType, fromStart: action.fromStart },
          this.clock,
        );
      case 'REDIRECTED':
        return nav.redirect(state, { url: action.url }, this.clock);
      case 'URL_REPLACED':
        return nav.replaceUrl(state, { tabId: action.tabId, url: action.url });
      case 'BACK':
        return nav.back(state);
      case 'FORWARD':
        return nav.forward(state);
      case 'RELOADED':
        return nav.reload(state);
      case 'NAVIGATION_FAILED':
        return nav.navigationFailed(state, { url: action.url, errorCode: action.errorCode });
      case 'TITLE_UPDATED':
        return nav.updateTitle(state, { tabId: action.tabId, title: action.title });
      case 'LOAD_STOPPED':
        return nav.loadStopped(state, { tabId: action.tabId });
      case 'NAVIGATION_ABORTED':
        return nav.navigationAborted(state, action);
      case 'TAB_DUPLICATED':
        return tabsOps.duplicateTab(state, { tabId: action.tabId }, this.clock);
      case 'TAB_CREATED':
        return tabsOps.openTab(
          state,
          { openerTabId: action.openerTabId, activate: action.activate },
          this.clock,
        );
      case 'TAB_SWITCHED':
        return tabsOps.switchTab(state, { tabId: action.tabId });
      case 'TAB_CLOSED':
        return tabsOps.closeTab(state, { tabId: action.tabId });
      case 'WORKSPACE_CREATED':
        return wsOps.createWorkspace(state, { name: action.name, color: action.color }, this.clock);
      case 'WORKSPACE_SWITCHED':
        return wsOps.switchWorkspace(state, { workspaceId: action.workspaceId });
      case 'WORKSPACE_RENAMED':
        return wsOps.renameWorkspace(state, action);
      case 'WORKSPACE_DELETED':
        return wsOps.deleteWorkspace(state, { workspaceId: action.workspaceId });
      case 'TAB_MOVED':
        return wsOps.moveTab(state, { tabId: action.tabId, workspaceId: action.workspaceId });
      case 'GROUP_CREATED':
        return groupOps.createGroup(
          state,
          { tabIds: action.tabIds, name: action.name, color: action.color },
          this.clock,
        );
      case 'GROUP_UPDATED':
        return groupOps.updateGroup(state, action);
      case 'TAB_GROUPED':
        return groupOps.setTabGroup(state, { tabId: action.tabId, groupId: action.groupId });
      case 'GROUP_UNGROUPED':
        return groupOps.ungroup(state, { groupId: action.groupId });
      case 'GROUP_CLOSED':
        return groupOps.closeGroup(state, { groupId: action.groupId });
      case 'TABS_GROUPED_BY_SITE':
        return groupOps.groupBySite(state, this.clock);
      case 'SESSION_RESTORED':
        return restoreSnapshot(state, { snapshot: action.snapshot, mode: action.mode }, this.clock);
    }
  }
}

function paramsOf(action: Action): Record<string, unknown> {
  // A snapshot is a whole session; the log records its size, not its contents.
  if (action.type === 'SESSION_RESTORED') {
    return { mode: action.mode, tabs: action.snapshot.tabOrder.length };
  }
  const { type, ...rest } = action as Record<string, unknown> & { type: string };
  return rest;
}

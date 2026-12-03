import type { HistoryEntry } from '../../shared/types';
import type { Clock } from './clock';

/**
 * Navigation intent registry — the fix for the feedback loop.
 *
 * The problem it solves. Our engine owns history. When the user clicks Back,
 * the engine moves its marker and then tells Chromium to go back. Chromium
 * performs the navigation and emits `did-navigate`. If that event is handled as
 * a fresh user navigation, the engine appends a new entry and truncates the
 * forward branch — silently destroying the exact behaviour the project exists
 * to demonstrate. The same hazard applies to a programmatic `loadURL` from the
 * address bar, which would otherwise be recorded twice.
 *
 * The fix. Every navigation the engine itself causes is registered here first,
 * with the tab it targets and what it expects to happen. When a Chromium
 * navigation event arrives, the handler asks this registry whether the
 * navigation was ours. If it was, the expectation is consumed and no history
 * change follows. If it was not, the navigation came from the page — a link, a
 * redirect, a pushState — and is recorded.
 *
 * Why expectations expire. A programmatic navigation can fail to produce an
 * event at all (an unreachable host, a cancelled load). A stale expectation
 * left in the registry would swallow the *next* genuine user navigation, which
 * is the same bug wearing a different hat. Expectations are therefore matched
 * at most once and time out.
 */

export type IntentKind =
  /** Engine-driven history traversal: Chromium's own back/forward. */
  | 'history'
  /** Engine-driven load of a URL the engine has already recorded. */
  | 'load'
  /** Engine-driven reload: expected to produce a navigation with no history effect. */
  | 'reload';

/**
 * How to undo a load's history effect if it never arrives (Stop, or replaced
 * by another navigation): see `navigationAborted` in navigation.ts.
 */
export interface AbortPlan {
  /** The entry the load was for. */
  entryId: string;
  /** For Back and Forward: the entry the marker left, to return to. Absent for a new page. */
  returnToEntryId?: string;
  /** For a new page: the forward branch it cut, restored if it is stopped. */
  restoreForward?: HistoryEntry[];
}

export interface NavigationIntent {
  token: string;
  tabId: string;
  kind: IntentKind;
  /** The URL the engine expects, when it knows it. Absent for history traversal. */
  url?: string;
  onAbort?: AbortPlan;
  createdAt: number;
  expiresAt: number;
}

/** How long an engine-caused navigation may take before we stop claiming it. */
export const INTENT_TTL_MS = 10_000;

export class IntentRegistry {
  private pending = new Map<string, NavigationIntent[]>();
  private seq = 0;

  constructor(
    private clock: Clock,
    private ttlMs: number = INTENT_TTL_MS,
  ) {}

  /** Register an engine-caused navigation before issuing it to Chromium. */
  expect(tabId: string, kind: IntentKind, url?: string, onAbort?: AbortPlan): NavigationIntent {
    this.sweep();
    const now = this.clock.now();
    this.seq += 1;
    const intent: NavigationIntent = {
      token: `intent-${this.seq}`,
      tabId,
      kind,
      url,
      onAbort,
      createdAt: now,
      expiresAt: now + this.ttlMs,
    };
    const list = this.pending.get(tabId) ?? [];
    list.push(intent);
    this.pending.set(tabId, list);
    return intent;
  }

  /**
   * Ask whether an observed navigation was one the engine caused, consuming the
   * expectation if so.
   *
   * An expectation with a URL claims only that URL (ignoring a trailing
   * slash). It never claims a different one: while an engine load is pending,
   * a link click, `#hash` change or pushState on the page is the page's own
   * navigation and must be recorded. A redirect moves the expectation to the
   * new URL instead (`retarget`). Only an expectation without a URL claims
   * whatever arrives next. Strict about the tab, and consumes at most one
   * expectation per event.
   */
  claim(tabId: string, url?: string): NavigationIntent | null {
    this.sweep();
    const list = this.pending.get(tabId);
    if (!list || list.length === 0) return null;

    let index = url ? list.findIndex((i) => i.url && sameTarget(i.url, url)) : -1;
    if (index === -1) index = list.findIndex((i) => !i.url);
    if (index === -1) return null;

    const [intent] = list.splice(index, 1);
    if (list.length === 0) this.pending.delete(tabId);
    else this.pending.set(tabId, list);
    return intent ?? null;
  }

  /**
   * The engine's newest pending load in a tab was redirected: expect the new
   * URL instead of the old one. Returns false when the tab has no pending
   * load, which means the redirect belongs to a navigation the page started.
   */
  retarget(tabId: string, url: string): boolean {
    this.sweep();
    const list = this.pending.get(tabId);
    const intent = list?.filter((i) => i.kind === 'load').at(-1);
    if (!intent) return false;
    intent.url = url;
    return true;
  }

  /**
   * Remove one expectation by its token, if it is still waiting: the load it
   * stood for ended without arriving. Returns null if it was already claimed.
   */
  take(tabId: string, token: string): NavigationIntent | null {
    const list = this.pending.get(tabId);
    const index = list?.findIndex((i) => i.token === token) ?? -1;
    if (!list || index === -1) return null;
    const [intent] = list.splice(index, 1);
    if (list.length === 0) this.pending.delete(tabId);
    return intent;
  }

  /** Drop every expectation for a tab. Called when a tab closes. */
  clearTab(tabId: string): void {
    this.pending.delete(tabId);
  }

  pendingCount(tabId?: string): number {
    this.sweep();
    if (tabId) return this.pending.get(tabId)?.length ?? 0;
    let n = 0;
    for (const list of this.pending.values()) n += list.length;
    return n;
  }

  private sweep(): void {
    const now = this.clock.now();
    for (const [tabId, list] of this.pending.entries()) {
      const live = list.filter((i) => i.expiresAt > now);
      if (live.length === 0) this.pending.delete(tabId);
      else if (live.length !== list.length) this.pending.set(tabId, live);
    }
  }
}

/** Two URLs name the same navigation target for intent-matching purposes. */
export function sameTarget(a: string, b: string): boolean {
  if (a === b) return true;
  const norm = (s: string) => {
    try {
      const u = new URL(s);
      const path =
        u.pathname.endsWith('/') && u.pathname !== '/' ? u.pathname.slice(0, -1) : u.pathname;
      return `${u.protocol}//${u.host}${path}${u.search}`;
    } catch {
      return s;
    }
  };
  return norm(a) === norm(b);
}

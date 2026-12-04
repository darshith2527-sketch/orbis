import type {
  ActionResult,
  BrowserState,
  HistoryEntry,
  NavigationType,
  Tab,
} from '../../shared/types';
import type { Clock } from './clock';
import { activeTab, cloneState, currentEntry } from './state';
import { normaliseUrl, titleFromUrl } from './url';

/**
 * Pure navigation handlers: (state, params) -> new state | refusal.
 *
 * None of these mutate the state they are given; each works on a clone. That is
 * what lets the dispatcher validate a candidate state before committing it.
 */

function entryId(state: BrowserState): string {
  return `entry-${state.nextEntrySeq}`;
}

/**
 * Visit a URL in the active tab.
 *
 * The one requirement everything else hangs off: whatever lies after the marker
 * is discarded before the new entry is appended. The slice is unconditional —
 * when the marker is already last it is a no-op — so there is no branch to get
 * wrong and no "did we remember to check?" bug.
 */
export function visit(
  state: BrowserState,
  params: { url: string; navigationType?: NavigationType; fromStart?: boolean },
  clock: Clock,
): ActionResult {
  const tab = activeTab(state);
  if (!tab) return { ok: false, reason: 'NO_ACTIVE_TAB' };

  const normalised = normaliseUrl(params.url);
  if (!normalised.ok || !normalised.url) return { ok: false, reason: 'INVALID_URL' };

  const next = cloneState(state);
  const t = next.tabs[tab.id];
  // From the Start page that Back reached, the user stands before the tab's
  // first page: everything in the path lies ahead and is discarded, as a new
  // visit discards any forward branch.
  if (params.fromStart) t.currentIndex = -1;

  const discarded = t.entries.length - (t.currentIndex + 1);
  // Where this page was reached from: the page on screen, or for a tab's first
  // page, the page its opener was showing.
  const opener = t.openerTabId ? next.tabs[t.openerTabId] : undefined;
  const fromEntryId =
    t.entries[t.currentIndex]?.id ?? (opener ? opener.entries[opener.currentIndex]?.id : undefined);
  t.entries = t.entries.slice(0, t.currentIndex + 1);

  const entry: HistoryEntry = {
    id: entryId(next),
    tabId: t.id,
    url: normalised.url,
    title: normalised.title ?? titleFromUrl(normalised.url),
    visitedAt: clock.now(),
    navigationType: params.navigationType ?? 'address-bar',
    ...(fromEntryId ? { fromEntryId } : {}),
  };
  next.nextEntrySeq += 1;

  t.entries.push(entry);
  // Derived from length rather than incremented: the marker cannot drift from
  // the data even if the append logic changes later.
  t.currentIndex = t.entries.length - 1;
  t.title = entry.title;
  t.isLoading = true;
  t.loadError = null;

  return {
    ok: true,
    state: next,
    detail: { url: entry.url, discardedCount: Math.max(0, discarded) },
  };
}

/**
 * A server or client redirect of an in-flight navigation.
 *
 * Policy: replace the current entry in place. A redirect is not a second
 * navigation the user made, so appending would leave an unreachable
 * intermediate URL in history and make Back appear to do nothing.
 */
export function redirect(state: BrowserState, params: { url: string }, clock: Clock): ActionResult {
  const tab = activeTab(state);
  if (!tab) return { ok: false, reason: 'NO_ACTIVE_TAB' };

  const existing = currentEntry(tab);
  if (!existing) return { ok: false, reason: 'EMPTY_TAB' };

  const normalised = normaliseUrl(params.url);
  if (!normalised.ok || !normalised.url) return { ok: false, reason: 'INVALID_URL' };

  const next = cloneState(state);
  const t = next.tabs[tab.id];
  const target = t.entries[t.currentIndex];
  const from = target.url;

  target.url = normalised.url;
  target.title = normalised.title ?? titleFromUrl(normalised.url);
  target.visitedAt = clock.now();
  target.navigationType = 'redirect';
  t.title = target.title;
  t.loadError = null;

  return { ok: true, state: next, detail: { from, to: target.url, replaced: true } };
}

/**
 * Whether visiting `url` in this tab would only show again the page it is on.
 *
 * Browsers treat that as a reload: opening the page you are already on adds
 * no new step, so Back is not left pointing at a copy of the same page. The
 * forward branch is kept too, since nothing new was visited. Not used for a
 * visit from the Start page that Back reached: there the tab's path starts over.
 */
export function isSameEntryVisit(tab: Tab | null | undefined, url: string): boolean {
  const entry = tab ? currentEntry(tab) : undefined;
  if (!entry) return false;
  const normalised = normaliseUrl(url);
  return normalised.ok && !!normalised.url && normalised.url === entry.url;
}

/**
 * The page changed its own address without making a new step: a
 * history.replaceState, or a single-page site settling on its canonical URL as
 * it loads. Chromium keeps one history entry for that, and so does ORBIS —
 * the current entry's address is updated in place. Recording it as a new visit
 * would leave invisible copies of the page behind it, and Back would walk into
 * them instead of leaving.
 */
export function replaceUrl(
  state: BrowserState,
  params: { tabId: string; url: string },
): ActionResult {
  const tab = state.tabs[params.tabId];
  if (!tab) return { ok: false, reason: 'NO_SUCH_TAB' };
  const entry = currentEntry(tab);
  if (!entry) return { ok: false, reason: 'EMPTY_TAB' };
  const normalised = normaliseUrl(params.url);
  if (!normalised.ok || !normalised.url) return { ok: false, reason: 'INVALID_URL' };

  const next = cloneState(state);
  const target = next.tabs[tab.id].entries[tab.currentIndex];
  const from = target.url;
  target.url = normalised.url;
  return { ok: true, state: next, detail: { from, to: target.url, noop: from === target.url } };
}

/** Back: move the marker one step toward the start. Never removes an entry. */
export function back(state: BrowserState): ActionResult {
  const tab = activeTab(state);
  if (!tab) return { ok: false, reason: 'NO_ACTIVE_TAB' };
  // `<= 0` covers both the empty tab (-1) and the first page (0) in one guard.
  if (tab.currentIndex <= 0) return { ok: false, reason: 'NO_PREVIOUS_PAGE' };

  const next = cloneState(state);
  const t = next.tabs[tab.id];
  const from = t.currentIndex;
  t.currentIndex = from - 1;
  t.title = t.entries[t.currentIndex].title;
  t.isLoading = true;
  t.loadError = null;

  return { ok: true, state: next, detail: { from, to: t.currentIndex } };
}

/** Forward: move the marker one step toward the end. */
export function forward(state: BrowserState): ActionResult {
  const tab = activeTab(state);
  if (!tab) return { ok: false, reason: 'NO_ACTIVE_TAB' };
  // On an empty tab this is -1 >= -1, so it refuses without a special case.
  if (tab.currentIndex >= tab.entries.length - 1) return { ok: false, reason: 'NO_FORWARD_PAGE' };

  const next = cloneState(state);
  const t = next.tabs[tab.id];
  const from = t.currentIndex;
  t.currentIndex = from + 1;
  t.title = t.entries[t.currentIndex].title;
  t.isLoading = true;
  t.loadError = null;

  return { ok: true, state: next, detail: { from, to: t.currentIndex } };
}

/**
 * Reload.
 *
 * Policy: no history change whatsoever. Reload re-fetches the current entry; it
 * is not a navigation. Appending here would grow history without the user
 * going anywhere, and would truncate a forward branch they can still reach.
 */
export function reload(state: BrowserState): ActionResult {
  const tab = activeTab(state);
  if (!tab) return { ok: false, reason: 'NO_ACTIVE_TAB' };
  const entry = currentEntry(tab);
  if (!entry) return { ok: false, reason: 'EMPTY_TAB' };

  const next = cloneState(state);
  next.tabs[tab.id].isLoading = true;
  next.tabs[tab.id].loadError = null;

  return { ok: true, state: next, detail: { url: entry.url } };
}

/**
 * A navigation that failed (DNS failure, offline, server unreachable).
 *
 * Policy: history is left exactly as it was and the tab keeps showing its
 * current entry. The failure is recorded in the action log, not in history —
 * a page that never loaded is not somewhere the user has been.
 */
export function navigationFailed(
  state: BrowserState,
  params: { url: string; errorCode?: string | number },
): ActionResult {
  const tab = activeTab(state);
  if (!tab) return { ok: false, reason: 'NO_ACTIVE_TAB' };

  const next = cloneState(state);
  next.tabs[tab.id].isLoading = false;
  // Kept until the tab's next navigation, so the UI can explain the blank page.
  // History is untouched: the failed entry stays, as in every mainstream browser.
  next.tabs[tab.id].loadError = {
    url: params.url,
    code: params.errorCode === undefined ? null : String(params.errorCode),
  };

  return {
    ok: true,
    state: next,
    detail: { url: params.url, errorCode: params.errorCode ?? null },
  };
}

/** Chromium reported the real document title; store it against the current entry. */
export function updateTitle(
  state: BrowserState,
  params: { tabId: string; title: string },
): ActionResult {
  const tab = state.tabs[params.tabId];
  if (!tab) return { ok: false, reason: 'NO_SUCH_TAB' };
  const entry = currentEntry(tab);
  if (!entry) return { ok: false, reason: 'EMPTY_TAB' };

  const title = params.title.trim();
  if (!title) return { ok: false, reason: 'INVALID_URL' };

  const next = cloneState(state);
  const t = next.tabs[params.tabId];
  t.entries[t.currentIndex].title = title;
  t.title = title;
  // Not the end of loading: a page's <title> usually arrives long before the
  // rest of it. LOAD_STOPPED (did-stop-loading) ends it; clearing it here took
  // the spinner and Stop away from pages still loading.

  return { ok: true, state: next, detail: { tabId: params.tabId, title } };
}

/**
 * Chromium finished loading the tab (did-stop-loading). This — not a title
 * change — is what ends the loading state: a reload, a pushState or a page with
 * no <title> never fires a title update, and the spinner would never stop.
 * History is untouched.
 */
export function loadStopped(state: BrowserState, params: { tabId: string }): ActionResult {
  const tab = state.tabs[params.tabId];
  if (!tab) return { ok: false, reason: 'NO_SUCH_TAB' };

  const next = cloneState(state);
  next.tabs[params.tabId].isLoading = false;
  return { ok: true, state: next, detail: { tabId: params.tabId } };
}

export function historyOf(tab: Tab): HistoryEntry[] {
  return tab.entries;
}

/**
 * A load the engine started never arrived: the user pressed Stop, or another
 * navigation replaced it first. Chromium still shows the page it was on, so the
 * history effect recorded when the load began is undone to match.
 *
 * - A new page (`returnToEntryId` absent) is removed: it was never shown, as
 *   browsers do with a page that never loaded. If it was the current entry,
 *   the marker moves back onto the page still on screen.
 * - A Back or Forward (`returnToEntryId` set) moves the marker back to the page
 *   it left, but only if the marker is still on the entry that was being
 *   loaded. If anything moved it since, that later step stands.
 *
 * A request for an entry that is gone or no longer current changes nothing and
 * still succeeds: the abort arrived after something superseded it.
 */
export function navigationAborted(
  state: BrowserState,
  params: {
    tabId: string;
    entryId: string;
    returnToEntryId?: string;
    restoreForward?: HistoryEntry[];
  },
): ActionResult {
  const tab = state.tabs[params.tabId];
  if (!tab) return { ok: false, reason: 'NO_SUCH_TAB' };
  const index = tab.entries.findIndex((e) => e.id === params.entryId);
  if (index === -1) return { ok: true, state, detail: { changed: false } };

  const next = cloneState(state);
  const t = next.tabs[tab.id];

  if (params.returnToEntryId !== undefined) {
    const back = t.entries.findIndex((e) => e.id === params.returnToEntryId);
    if (t.currentIndex !== index || back === -1)
      return { ok: true, state, detail: { changed: false } };
    t.currentIndex = back;
  } else {
    const wasCurrentAndLast = index === t.currentIndex && index === t.entries.length - 1;
    t.entries.splice(index, 1);
    if (index <= t.currentIndex) t.currentIndex -= 1;
    // Stopped, the page never cut anything: the forward branch it cut when
    // the load began comes back, as in other browsers. Not when something
    // else has happened since: then that later step decides.
    if (wasCurrentAndLast && params.restoreForward?.length) {
      const taken = new Set(Object.values(next.tabs).flatMap((x) => x.entries.map((e) => e.id)));
      const back = params.restoreForward.filter((e) => e.tabId === t.id && !taken.has(e.id));
      t.entries.push(...back.map((e) => ({ ...e })));
      // A visit from the Start page cut the whole path; it comes back with the
      // marker on its first page, where Back had left it.
      if (t.currentIndex === -1 && t.entries.length) t.currentIndex = 0;
    }
  }

  const current = t.entries[t.currentIndex];
  t.title = current ? current.title : 'New Tab';
  t.loadError = null;
  t.isLoading = false;
  return {
    ok: true,
    state: next,
    detail: {
      changed: true,
      removed: params.returnToEntryId === undefined,
      entryId: params.entryId,
    },
  };
}

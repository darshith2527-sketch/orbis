import type { BrowserState, HistoryEntry } from '../../shared/types';

/**
 * Derivations over recorded engine state.
 *
 * Everything the internal pages display comes from here, and everything here is
 * computed from data the engine actually recorded. Nothing is sampled, seeded
 * or invented: if a page has nothing to show, these return empty and the view
 * renders an empty state.
 *
 * Pure functions, so they are unit-tested without a browser.
 */

export interface EntryWithTab extends HistoryEntry {
  tabTitle: string;
}

/** Every history entry across every tab, newest first. */
export function allEntries(state: BrowserState): EntryWithTab[] {
  const out: EntryWithTab[] = [];
  for (const tabId of state.tabOrder) {
    const tab = state.tabs[tabId];
    if (!tab) continue;
    // A duplicated tab's copied entries are not visits of their own.
    for (const entry of tab.entries) if (!entry.copyOf) out.push({ ...entry, tabTitle: tab.title });
  }
  return out.sort((a, b) => b.visitedAt - a.visitedAt);
}

/** Label for a visit whose tab is no longer open. */
export const CLOSED_TAB = 'Closed tab';

/**
 * The saved visit archive joined with the live engine state, newest first.
 *
 * Live entries win: they carry the freshest title even if the archive hasn't
 * caught up. An archived visit is credited to an open tab only if that tab
 * still holds it — tab ids repeat across restarts, so a matching id alone
 * doesn't mean the same tab.
 */
export function mergeVisits(
  visits: HistoryEntry[],
  state: BrowserState,
  clearedBefore = 0,
): EntryWithTab[] {
  const byId = new Map<string, EntryWithTab>();
  for (const v of visits) byId.set(v.id, { ...v, tabTitle: CLOSED_TAB });
  // Open tabs keep cleared pages for Back and Forward, but history doesn't show them.
  for (const e of allEntries(state)) if (e.visitedAt > clearedBefore) byId.set(e.id, e);
  return [...byId.values()].sort((a, b) => b.visitedAt - a.visitedAt);
}

/** The tabs the strip shows: the active workspace's, in strip order. */
export function workspaceTabs(state: BrowserState): string[] {
  return state.tabOrder.filter((id) => state.tabs[id]?.workspaceId === state.activeWorkspaceId);
}

export function domainOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

export interface DomainCount {
  domain: string;
  count: number;
}

/** Visit counts per domain, busiest first. A repeat visit counts again. */
export function domainCounts(entries: HistoryEntry[]): DomainCount[] {
  const counts = new Map<string, number>();
  for (const e of entries) {
    const d = domainOf(e.url);
    counts.set(d, (counts.get(d) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([domain, count]) => ({ domain, count }))
    .sort((a, b) => b.count - a.count || a.domain.localeCompare(b.domain));
}

/** How navigations were started. Reports only types actually present. */
export function navigationTypeCounts(entries: HistoryEntry[]): { type: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const e of entries) counts.set(e.navigationType, (counts.get(e.navigationType) ?? 0) + 1);
  return [...counts.entries()]
    .map(([type, count]) => ({ type, count }))
    .sort((a, b) => b.count - a.count);
}

export interface DayGroup {
  key: string;
  label: string;
  entries: EntryWithTab[];
}

/** Entries bucketed by local calendar day, newest day first. */
export function groupByDay(entries: EntryWithTab[], now = Date.now()): DayGroup[] {
  const dayKey = (t: number) => {
    const d = new Date(t);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  const todayKey = dayKey(now);
  const yesterdayKey = dayKey(now - 86_400_000);

  const buckets = new Map<string, EntryWithTab[]>();
  for (const e of entries) {
    const k = dayKey(e.visitedAt);
    const list = buckets.get(k) ?? [];
    list.push(e);
    buckets.set(k, list);
  }

  return [...buckets.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([key, list]) => ({
      key,
      label:
        key === todayKey
          ? 'Today'
          : key === yesterdayKey
            ? 'Yesterday'
            : new Date(list[0].visitedAt).toLocaleDateString(undefined, {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
              }),
      entries: list,
    }));
}

export function formatTime(t: number): string {
  return new Date(t).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}

/* ------------------------------------------------------------------ *
 * Visual History Map — navigation relationships between PAGES.
 * ------------------------------------------------------------------ */

/* ------------------------------------------------------------------ *
 * Tab Relationship Map — parent/child relationships between TABS.
 * This is a different graph with different meaning. A page-navigation
 * graph and a tab-creation graph must never be merged.
 * ------------------------------------------------------------------ */

export interface TabNode {
  id: string;
  title: string;
  depth: number;
  entryCount: number;
  isActive: boolean;
  parentId?: string;
}

export interface TabGraph {
  nodes: TabNode[];
  edges: { from: string; to: string }[];
  /** Tabs opened directly by the user, with no opener. */
  roots: string[];
}

/**
 * Which tab opened which.
 *
 * Built from `openerTabId`, recorded when a tab is created from a link with
 * target=_blank, a window.open call, or any other tab-spawning navigation.
 * A tab the user opened themselves has no opener and is a root.
 */
export function buildTabGraph(state: BrowserState): TabGraph {
  const nodes: TabNode[] = [];
  const edges: { from: string; to: string }[] = [];
  const roots: string[] = [];

  const depthOf = (tabId: string, seen = new Set<string>()): number => {
    const tab = state.tabs[tabId];
    if (!tab || !tab.openerTabId || seen.has(tabId)) return 0;
    if (!state.tabs[tab.openerTabId]) return 0;
    seen.add(tabId);
    return 1 + depthOf(tab.openerTabId, seen);
  };

  for (const tabId of state.tabOrder) {
    const tab = state.tabs[tabId];
    if (!tab) continue;
    const parentId = tab.openerTabId && state.tabs[tab.openerTabId] ? tab.openerTabId : undefined;
    nodes.push({
      id: tab.id,
      title: tab.title,
      depth: depthOf(tab.id),
      entryCount: tab.entries.length,
      isActive: state.activeTabId === tab.id,
      parentId,
    });
    if (parentId) edges.push({ from: parentId, to: tab.id });
    else roots.push(tab.id);
  }

  return { nodes, edges, roots };
}

/* ------------------------------------------------------------------ *
 * Insights
 * ------------------------------------------------------------------ */

export interface Insights {
  totalPages: number;
  uniqueDomains: number;
  openTabs: number;
  actionsRecorded: number;
  /** Refused among the newest actions the log still holds (see LOG_CAP). */
  refusedActions: number;
  topDomains: DomainCount[];
  navigationTypes: { type: string; count: number }[];
  busiestTab: { title: string; count: number } | null;
  firstVisitAt: number | null;
  lastVisitAt: number | null;
}

/**
 * Insights computed only from what was recorded.
 *
 * Deliberately absent: time-on-site. The engine records when a page was visited
 * but not when it was left, so any "time spent" figure would be a guess dressed
 * as a measurement. It is omitted rather than estimated.
 */
export function buildInsights(
  state: BrowserState,
  entries: HistoryEntry[] = allEntries(state),
): Insights {
  const domains = domainCounts(entries);

  let busiest: { title: string; count: number } | null = null;
  for (const tabId of state.tabOrder) {
    const tab = state.tabs[tabId];
    if (!tab) continue;
    if (!busiest || tab.entries.length > busiest.count) {
      busiest = { title: tab.title, count: tab.entries.length };
    }
  }

  const times = entries.map((e) => e.visitedAt);

  return {
    totalPages: entries.length,
    uniqueDomains: domains.length,
    openTabs: state.tabOrder.length,
    // Every action since ORBIS started; the log itself keeps only the newest.
    actionsRecorded: state.nextLogSeq - 1,
    refusedActions: state.log.filter((r) => r.outcome === 'REFUSED').length,
    topDomains: domains.slice(0, 8),
    navigationTypes: navigationTypeCounts(entries),
    busiestTab: busiest && busiest.count > 0 ? busiest : null,
    firstVisitAt: times.length ? Math.min(...times) : null,
    lastVisitAt: times.length ? Math.max(...times) : null,
  };
}

/* ------------------------------------------------------------------ *
 * Start page activity
 * ------------------------------------------------------------------ */

export interface DayCount {
  /** Local midnight of the day. */
  day: number;
  count: number;
}

/** Visits per local calendar day for the last `days` days, oldest first, today last. */
export function dailyVisits(entries: HistoryEntry[], days = 7, now = Date.now()): DayCount[] {
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const out: DayCount[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    out.push({ day: d.getTime(), count: 0 });
  }
  const first = out[0].day;
  for (const e of entries) {
    if (e.visitedAt < first) continue;
    const d = new Date(e.visitedAt);
    d.setHours(0, 0, 0, 0);
    const slot = out.find((s) => s.day === d.getTime());
    if (slot) slot.count += 1;
  }
  return out;
}

export interface RecentSite {
  domain: string;
  title: string;
  url: string;
  visitedAt: number;
}

/** The most recently visited sites, one row per domain, newest first. */
export function recentSites(entries: HistoryEntry[], limit = 4): RecentSite[] {
  const seen = new Set<string>();
  const out: RecentSite[] = [];
  for (const e of [...entries].sort((a, b) => b.visitedAt - a.visitedAt)) {
    const domain = domainOf(e.url);
    if (seen.has(domain)) continue;
    seen.add(domain);
    out.push({ domain, title: e.title, url: e.url, visitedAt: e.visitedAt });
    if (out.length === limit) break;
  }
  return out;
}

/** How a page was reached, in words for people rather than the engine's codes. */
export const NAVIGATION_LABELS: Record<string, string> = {
  'address-bar': 'Address bar',
  link: 'Link',
  redirect: 'Redirect',
  reload: 'Reload',
  history: 'Back or Forward',
  'same-document': 'Within the page',
  restore: 'Restored',
};

export function navigationLabel(type: string): string {
  return NAVIGATION_LABELS[type] ?? type;
}

/* ------------------------------------------------------------------ *
 * Insights: ranges, hours and sittings
 * ------------------------------------------------------------------ */

export type InsightRange = 'today' | '7d' | '30d' | 'all';

export const INSIGHT_RANGES: { id: InsightRange; label: string }[] = [
  { id: 'today', label: 'Today' },
  { id: '7d', label: '7 days' },
  { id: '30d', label: '30 days' },
  { id: 'all', label: 'All' },
];

/** Local midnight that starts a range, or null for all time. */
export function rangeStart(range: InsightRange, now = Date.now()): number | null {
  if (range === 'all') return null;
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  if (range === '7d') d.setDate(d.getDate() - 6);
  if (range === '30d') d.setDate(d.getDate() - 29);
  return d.getTime();
}

/** Visits within a range, and on one site if one is chosen. */
export function filterVisits<T extends HistoryEntry>(
  entries: T[],
  range: InsightRange,
  site: string | null,
  now = Date.now(),
): T[] {
  const from = rangeStart(range, now);
  return entries.filter(
    (e) => (from === null || e.visitedAt >= from) && (!site || domainOf(e.url) === site),
  );
}

/** Visits in each hour of the local day, 0 to 23. */
export function hourlyVisits(entries: HistoryEntry[]): number[] {
  const out = new Array<number>(24).fill(0);
  for (const e of entries) out[new Date(e.visitedAt).getHours()] += 1;
  return out;
}

/** A run of visits with no gap longer than the limit between them. */
export interface Sitting {
  start: number;
  end: number;
  pages: number;
}

/** Two visits more than this apart belong to separate sittings. */
export const SITTING_GAP_MS = 30 * 60_000;

/**
 * Visits grouped into sittings, newest first. A sitting runs from its first
 * visit to its last: it says when you were browsing, not how long a page was
 * read, which is never recorded.
 */
export function sittings(entries: HistoryEntry[], gap = SITTING_GAP_MS): Sitting[] {
  const times = entries.map((e) => e.visitedAt).sort((a, b) => a - b);
  const out: Sitting[] = [];
  for (const t of times) {
    const last = out[out.length - 1];
    if (last && t - last.end <= gap) {
      last.end = t;
      last.pages += 1;
    } else {
      out.push({ start: t, end: t, pages: 1 });
    }
  }
  return out.reverse();
}

/** Days a range covers, for the daily chart: all time is capped at 90. */
export function rangeDays(range: InsightRange, entries: HistoryEntry[], now = Date.now()): number {
  if (range === 'today') return 1;
  if (range === '7d') return 7;
  if (range === '30d') return 30;
  if (entries.length === 0) return 7;
  const first = new Date(Math.min(...entries.map((e) => e.visitedAt)));
  first.setHours(0, 0, 0, 0);
  const days = Math.round((rangeStart('today', now)! - first.getTime()) / 86_400_000) + 1;
  return Math.min(90, Math.max(7, days));
}

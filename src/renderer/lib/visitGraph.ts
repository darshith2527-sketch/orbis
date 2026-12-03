import type { BrowserState, NavigationType } from '../../shared/types';
import { domainOf, type EntryWithTab } from './derive';

/**
 * The Visual History Map's model: every page visited, grouped by site, joined
 * by the navigations actually made between them.
 *
 * A page is a URL (ignoring the #fragment). An edge from A to B means a visit
 * to B was recorded as reached from a visit to A — the engine writes that down
 * at the moment of navigation (`fromEntryId`). Nothing is inferred from shared
 * domains, timing or similarity. Visits recorded before that field existed
 * have no edge, except inside tabs still open, whose path order is itself a
 * record of how they were reached.
 *
 * Pure: unit-tested without a browser.
 */

export type EdgeKind = 'link' | 'typed' | 'new-tab' | 'other';
export const EDGE_KINDS: readonly EdgeKind[] = ['link', 'typed', 'new-tab', 'other'];
export const EDGE_LABELS: Record<EdgeKind, string> = {
  link: 'Followed a link',
  typed: 'Typed or searched',
  'new-tab': 'Opened in a new tab',
  other: 'Other',
};

export interface PageNode {
  id: string;
  url: string;
  title: string;
  site: string;
  visits: number;
  firstAt: number;
  lastAt: number;
  /** Showing in the active tab right now. */
  isCurrent: boolean;
  /** Showing in some open tab. */
  isOpen: boolean;
}

export interface SiteNode {
  id: string;
  domain: string;
  /** Page ids, most visited first. */
  pages: string[];
  visits: number;
}

export interface NavEdge {
  from: string;
  to: string;
  /** How many times this navigation was made. */
  count: number;
  kind: EdgeKind;
}

export interface VisitGraph {
  pages: Record<string, PageNode>;
  /** Most visited first. */
  sites: SiteNode[];
  edges: NavEdge[];
  visits: number;
  /** Distinct calendar days with at least one visit. */
  days: number;
}

export type Range = 'today' | '7d' | '30d' | 'all';
export const RANGE_LABELS: Record<Range, string> = {
  today: 'Today',
  '7d': 'Last 7 days',
  '30d': 'Last 30 days',
  all: 'All time',
};

/** The earliest moment a range includes. */
export function rangeStart(range: Range, now = Date.now()): number {
  if (range === 'all') return 0;
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  const back = range === 'today' ? 0 : range === '7d' ? 6 : 29;
  d.setDate(d.getDate() - back);
  return d.getTime();
}

export function pageKey(url: string): string {
  const hash = url.indexOf('#');
  return `p:${hash === -1 ? url : url.slice(0, hash)}`;
}

function kindOf(type: NavigationType, crossTab: boolean): EdgeKind {
  if (crossTab) return 'new-tab';
  if (type === 'link') return 'link';
  if (type === 'address-bar') return 'typed';
  return 'other';
}

export function buildVisitGraph(
  visits: EntryWithTab[],
  state: BrowserState,
  since = 0,
): VisitGraph {
  const byEntry = new Map<string, EntryWithTab>();
  for (const v of visits) byEntry.set(v.id, v);

  // Visits from before `fromEntryId` existed: inside an open tab, the entry
  // before is where it came from.
  const previous = new Map<string, string>();
  for (const tab of Object.values(state.tabs)) {
    tab.entries.forEach((e, i) => {
      if (i > 0 && !e.fromEntryId) previous.set(e.id, tab.entries[i - 1].id);
    });
  }

  const current = new Set<string>();
  for (const tab of Object.values(state.tabs)) {
    const e = tab.entries[tab.currentIndex];
    if (e) current.add(pageKey(e.url));
  }
  const active = state.activeTabId ? state.tabs[state.activeTabId] : undefined;
  const activeEntry = active?.entries[active.currentIndex];
  const here = activeEntry ? pageKey(activeEntry.url) : null;

  const pages: Record<string, PageNode> = {};
  const dayKeys = new Set<string>();
  let count = 0;
  // Oldest first, so the newest title wins.
  const inRange = visits
    .filter((v) => v.visitedAt >= since && !v.copyOf)
    .sort((a, b) => a.visitedAt - b.visitedAt);

  for (const v of inRange) {
    count += 1;
    const d = new Date(v.visitedAt);
    dayKeys.add(`${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`);
    const id = pageKey(v.url);
    const p = pages[id];
    if (p) {
      p.visits += 1;
      p.lastAt = v.visitedAt;
      if (v.title) p.title = v.title;
    } else {
      pages[id] = {
        id,
        url: v.url,
        title: v.title || v.url,
        site: domainOf(v.url) || v.url,
        visits: 1,
        firstAt: v.visitedAt,
        lastAt: v.visitedAt,
        isCurrent: id === here,
        isOpen: current.has(id),
      };
    }
  }

  const edgeMap = new Map<string, NavEdge>();
  for (const v of inRange) {
    const fromId = v.fromEntryId ?? previous.get(v.id);
    const from = fromId ? byEntry.get(fromId) : undefined;
    if (!from) continue;
    const a = pageKey(from.url);
    const b = pageKey(v.url);
    if (a === b || !pages[a]) continue;
    const kind = kindOf(v.navigationType, from.tabId !== v.tabId);
    const key = `${a}\u0000${b}`;
    const known = edgeMap.get(key);
    if (known) {
      known.count += 1;
      // A link beats a typed visit beats anything else, as the label for the pair.
      if (EDGE_KINDS.indexOf(kind) < EDGE_KINDS.indexOf(known.kind)) known.kind = kind;
    } else {
      edgeMap.set(key, { from: a, to: b, count: 1, kind });
    }
  }

  const siteMap = new Map<string, SiteNode>();
  for (const p of Object.values(pages)) {
    const s = siteMap.get(p.site) ?? { id: `s:${p.site}`, domain: p.site, pages: [], visits: 0 };
    s.pages.push(p.id);
    s.visits += p.visits;
    siteMap.set(p.site, s);
  }
  const sites = [...siteMap.values()];
  for (const s of sites) {
    s.pages.sort((a, b) => pages[b].visits - pages[a].visits || pages[b].lastAt - pages[a].lastAt);
  }
  sites.sort((a, b) => b.visits - a.visits || a.domain.localeCompare(b.domain));

  return { pages, sites, edges: [...edgeMap.values()], visits: count, days: dayKeys.size };
}

/* ------------------------------------------------------------------ *
 * Layout: you at the centre, sites on an inner ring, each site's pages
 * fanned out beyond it. Deterministic, so the map doesn't move between
 * renders and the same history always draws the same way.
 * ------------------------------------------------------------------ */

export interface Point {
  x: number;
  y: number;
  /** Direction from the centre, in radians; labels sit on the outer side. */
  angle: number;
  r: number;
}

export interface Layout {
  hub: Point;
  sites: Record<string, Point>;
  pages: Record<string, Point>;
  /** Sites drawn, most visited first. */
  shown: SiteNode[];
}

const SITE_RING = 210;
const PAGE_RING = 380;
const ROW_GAP = 70;
const PAGE_SPACING = 58;

export function nodeRadius(visits: number, kind: 'page' | 'site'): number {
  const grow = Math.log2(visits + 1);
  return kind === 'site' ? 11 + Math.min(11, grow * 2.4) : 5 + Math.min(7, grow * 1.8);
}

export function layoutGraph(graph: VisitGraph, maxSites: number): Layout {
  const shown = graph.sites.slice(0, Math.max(0, maxSites));
  const hub: Point = { x: 0, y: 0, angle: 0, r: 24 };
  const sites: Record<string, Point> = {};
  const pages: Record<string, Point> = {};
  const weight = shown.reduce((n, s) => n + Math.max(1, s.pages.length), 0);

  let start = -Math.PI / 2;
  for (const site of shown) {
    const span = weight ? (2 * Math.PI * Math.max(1, site.pages.length)) / weight : 0;
    const mid = start + span / 2;
    const ring = shown.length === 1 ? 0 : SITE_RING;
    sites[site.id] = {
      x: Math.cos(mid) * ring,
      y: Math.sin(mid) * ring,
      angle: mid,
      r: nodeRadius(site.visits, 'site'),
    };

    // Fill rows outward, each holding as many pages as fit along its arc.
    let placed = 0;
    let row = 0;
    const usable = Math.min(span, 2 * Math.PI) * 0.86;
    while (placed < site.pages.length) {
      const radius = PAGE_RING + row * ROW_GAP;
      const fit = Math.max(1, Math.floor((usable * radius) / PAGE_SPACING));
      const take = site.pages.slice(placed, placed + fit);
      take.forEach((id, i) => {
        const a = take.length === 1 ? mid : mid - usable / 2 + (usable * (i + 0.5)) / take.length;
        pages[id] = {
          x: Math.cos(a) * radius,
          y: Math.sin(a) * radius,
          angle: a,
          r: nodeRadius(graph.pages[id].visits, 'page'),
        };
      });
      placed += take.length;
      row += 1;
    }
    start += span;
  }
  return { hub, sites, pages, shown };
}

/** Pages joined to `id` by a navigation either way, and the edges doing it. */
export function neighbours(graph: VisitGraph, id: string): Set<string> {
  const out = new Set<string>([id]);
  for (const e of graph.edges) {
    if (e.from === id) out.add(e.to);
    if (e.to === id) out.add(e.from);
  }
  return out;
}

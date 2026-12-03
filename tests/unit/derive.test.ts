import { describe, expect, it } from 'vitest';
import { BrowserEngine } from '../../src/main/engine/dispatcher';
import { fakeClock } from '../../src/main/engine/clock';
import {
  allEntries,
  buildInsights,
  buildTabGraph,
  dailyVisits,
  recentSites,
  domainCounts,
  domainOf,
  groupByDay,
  navigationTypeCounts,
} from '../../src/renderer/lib/derive';
import {
  navigationLabel,
  filterVisits,
  hourlyVisits,
  sittings,
  rangeDays,
} from '../../src/renderer/lib/derive';
import { buildVisitGraph } from '../../src/renderer/lib/visitGraph';

const engine = () => new BrowserEngine(fakeClock());

describe('derivations run on recorded data only', () => {
  it('returns nothing at all for a fresh state', () => {
    const e = engine();
    const s = e.getState();
    expect(allEntries(s)).toEqual([]);
    expect(buildVisitGraph([], s).edges).toEqual([]);
    const insights = buildInsights(s);
    expect(insights.totalPages).toBe(0);
    expect(insights.topDomains).toEqual([]);
    expect(insights.busiestTab).toBeNull();
    expect(insights.firstVisitAt).toBeNull();
  });

  it('collects entries across tabs, newest first', () => {
    const e = engine();
    e.dispatch({ type: 'NAVIGATED', url: 'a.com' });
    e.dispatch({ type: 'TAB_CREATED' });
    e.dispatch({ type: 'NAVIGATED', url: 'b.com' });

    const entries = allEntries(e.getState());
    expect(entries).toHaveLength(2);
    expect(entries[0].url).toContain('b.com');
    expect(entries[0].visitedAt).toBeGreaterThan(entries[1].visitedAt);
  });

  it('counts domains, treating repeat visits as repeat visits', () => {
    const e = engine();
    for (const u of ['a.com/1', 'a.com/2', 'b.com']) e.dispatch({ type: 'NAVIGATED', url: u });
    expect(domainCounts(allEntries(e.getState()))).toEqual([
      { domain: 'a.com', count: 2 },
      { domain: 'b.com', count: 1 },
    ]);
  });

  it('strips www and survives a malformed url', () => {
    expect(domainOf('https://www.example.com/x')).toBe('example.com');
    expect(domainOf('not a url')).toBe('not a url');
  });

  it('reports only navigation types actually present', () => {
    const e = engine();
    e.dispatch({ type: 'NAVIGATED', url: 'a.com' });
    e.dispatch({ type: 'NAVIGATED', url: 'b.com', navigationType: 'link' });
    const types = navigationTypeCounts(allEntries(e.getState())).map((t) => t.type);
    expect(types.sort()).toEqual(['address-bar', 'link']);
    expect(types).not.toContain('redirect');
  });
});

describe('Tab Relationship Map — tab parent/child, a different graph', () => {
  it('treats a user-opened tab as a root with no edge', () => {
    const e = engine();
    e.dispatch({ type: 'TAB_CREATED' });
    const g = buildTabGraph(e.getState());
    expect(g.edges).toEqual([]);
    expect(g.roots).toHaveLength(2);
    expect(g.nodes.every((n) => n.depth === 0)).toBe(true);
  });

  it('records an edge and a depth when a tab is opened from another', () => {
    const e = engine();
    const parent = e.getState().activeTabId!;
    const child = e.dispatch({ type: 'TAB_CREATED', openerTabId: parent }).record.detail!
      .tabId as string;
    const grandchild = e.dispatch({ type: 'TAB_CREATED', openerTabId: child }).record.detail!
      .tabId as string;

    const g = buildTabGraph(e.getState());
    expect(g.edges).toEqual([
      { from: parent, to: child },
      { from: child, to: grandchild },
    ]);
    expect(g.nodes.find((n) => n.id === grandchild)!.depth).toBe(2);
    expect(g.roots).toEqual([parent]);
  });

  it('is not the same graph as the history map', () => {
    const e = engine();
    const parent = e.getState().activeTabId!;
    e.dispatch({ type: 'NAVIGATED', url: 'a.com' });
    e.dispatch({ type: 'NAVIGATED', url: 'b.com' });
    e.dispatch({ type: 'TAB_CREATED', openerTabId: parent });

    const s = e.getState();
    const history = buildVisitGraph(allEntries(s), s);
    const tabs = buildTabGraph(s);
    // Two pages joined by a navigation; two tabs joined by an opener.
    expect(Object.keys(history.pages)).toHaveLength(2);
    expect(history.edges).toHaveLength(1);
    expect(tabs.nodes).toHaveLength(2);
    expect(tabs.edges).toHaveLength(1);
    expect(history.edges[0]).not.toEqual(tabs.edges[0]);
  });

  it('drops an edge to a tab that has been closed', () => {
    const e = engine();
    const parent = e.getState().activeTabId!;
    const child = e.dispatch({ type: 'TAB_CREATED', openerTabId: parent }).record.detail!
      .tabId as string;
    e.dispatch({ type: 'TAB_CLOSED', tabId: child });
    expect(buildTabGraph(e.getState()).edges).toEqual([]);
  });
});

describe('insights', () => {
  it('counts pages, domains and refusals from the record', () => {
    const e = engine();
    for (const u of ['a.com', 'a.com/x', 'b.com']) e.dispatch({ type: 'NAVIGATED', url: u });
    e.dispatch({ type: 'FORWARD' }); // refused

    const i = buildInsights(e.getState());
    expect(i.totalPages).toBe(3);
    expect(i.uniqueDomains).toBe(2);
    expect(i.refusedActions).toBe(1);
    expect(i.busiestTab).toEqual({ title: 'b.com', count: 3 });
    expect(i.topDomains[0]).toEqual({ domain: 'a.com', count: 2 });
  });

  it('exposes no time-on-site figure, because none is measured', () => {
    const e = engine();
    e.dispatch({ type: 'NAVIGATED', url: 'a.com' });
    expect(Object.keys(buildInsights(e.getState()))).not.toContain('timeOnSite');
  });
});

describe('grouping by day', () => {
  it('labels today and yesterday, newest day first', () => {
    const now = Date.UTC(2026, 11, 3, 12, 0, 0);
    const mk = (t: number, id: string) => ({
      id,
      tabId: 'tab-1',
      url: 'https://a.com/',
      title: 'a.com',
      visitedAt: t,
      navigationType: 'address-bar' as const,
      tabTitle: 'a.com',
    });
    const groups = groupByDay(
      [mk(now, 'e1'), mk(now - 86_400_000, 'e2'), mk(now - 5 * 86_400_000, 'e3')],
      now,
    );
    expect(groups).toHaveLength(3);
    expect(groups[0].label).toBe('Today');
    expect(groups[1].label).toBe('Yesterday');
    expect(groups[2].label).not.toBe('Yesterday');
  });
});

describe('start page activity', () => {
  const at = (iso: string) => new Date(iso).getTime();
  const visit = (url: string, iso: string, id = url + iso) => ({
    id,
    tabId: 'tab-1',
    url,
    title: url,
    visitedAt: at(iso),
    navigationType: 'link' as const,
  });

  it('dailyVisits counts the last 7 local days, today last, empty days as zero', () => {
    const now = at('2026-12-03T15:00:00');
    const days = dailyVisits(
      [
        visit('https://a.com/', '2026-12-03T09:00:00'),
        visit('https://b.com/', '2026-12-03T10:00:00'),
        visit('https://c.com/', '2026-12-01T10:00:00'),
        visit('https://old.com/', '2026-11-20T10:00:00'),
      ],
      7,
      now,
    );
    expect(days).toHaveLength(7);
    expect(days.map((d) => d.count)).toEqual([0, 0, 0, 0, 1, 0, 2]);
  });

  it('recentSites gives one row per domain, newest first', () => {
    const sites = recentSites(
      [
        visit('https://a.com/1', '2026-12-03T09:00:00'),
        visit('https://b.com/', '2026-12-03T10:00:00'),
        visit('https://a.com/2', '2026-12-03T11:00:00'),
      ],
      4,
    );
    expect(sites.map((s) => [s.domain, s.url])).toEqual([
      ['a.com', 'https://a.com/2'],
      ['b.com', 'https://b.com/'],
    ]);
  });
});

describe('navigation labels', () => {
  it('has words for every way the engine records a navigation', () => {
    const types = [
      'address-bar',
      'link',
      'redirect',
      'reload',
      'history',
      'same-document',
      'restore',
    ];
    for (const t of types) expect(navigationLabel(t)).not.toBe(t);
  });
});

describe('insights ranges and sittings', () => {
  const at = (y: number, mo: number, d: number, h: number, mi = 0) =>
    new Date(y, mo, d, h, mi).getTime();
  const visit = (url: string, visitedAt: number) =>
    ({
      id: `e${visitedAt}`,
      tabId: 't',
      url,
      title: '',
      visitedAt,
      navigationType: 'typed',
    }) as never;
  const now = at(2026, 5, 10, 15);
  const v = [
    visit('https://a.com/1', at(2026, 5, 10, 9)),
    visit('https://www.a.com/2', at(2026, 5, 10, 9, 20)),
    visit('https://b.com', at(2026, 5, 10, 14)),
    visit('https://a.com/3', at(2026, 5, 5, 9)),
    visit('https://b.com', at(2026, 4, 1, 22)),
  ];

  it('filters by range and site', () => {
    expect(filterVisits(v, 'today', null, now)).toHaveLength(3);
    expect(filterVisits(v, '7d', null, now)).toHaveLength(4);
    expect(filterVisits(v, 'all', null, now)).toHaveLength(5);
    expect(filterVisits(v, '7d', 'a.com', now)).toHaveLength(3);
  });

  it('counts visits by hour', () => {
    const h = hourlyVisits(v);
    expect(h[9]).toBe(3);
    expect(h[22]).toBe(1);
    expect(h.reduce((a, b) => a + b)).toBe(5);
  });

  it('splits sittings at gaps over half an hour, newest first', () => {
    const s = sittings(v.slice(0, 3));
    expect(s.map((x) => x.pages)).toEqual([1, 2]);
    expect(s[1].end - s[1].start).toBe(20 * 60_000);
  });

  it('sizes the daily chart to the range', () => {
    expect(rangeDays('30d', v, now)).toBe(30);
    expect(rangeDays('all', v, now)).toBe(41);
    expect(rangeDays('all', [], now)).toBe(7);
  });
});

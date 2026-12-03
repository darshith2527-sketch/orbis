import { describe, expect, it } from 'vitest';
import { BrowserEngine } from '../../src/main/engine/dispatcher';
import { fakeClock } from '../../src/main/engine/clock';
import { allEntries, mergeVisits } from '../../src/renderer/lib/derive';
import {
  buildVisitGraph,
  layoutGraph,
  neighbours,
  pageKey,
  rangeStart,
} from '../../src/renderer/lib/visitGraph';

const engine = () => new BrowserEngine(fakeClock());
const graphOf = (e: BrowserEngine, since = 0) =>
  buildVisitGraph(allEntries(e.getState()), e.getState(), since);
const key = (u: string) => pageKey(u);

describe('the engine records where each visit came from', () => {
  it('the previous page in the tab, none for the first, the opener for a new tab', () => {
    const e = engine();
    e.dispatch({ type: 'NAVIGATED', url: 'https://a.com' });
    e.dispatch({ type: 'NAVIGATED', url: 'https://b.com', navigationType: 'link' });
    e.dispatch({ type: 'TAB_CREATED', openerTabId: 'tab-1' });
    e.dispatch({ type: 'NAVIGATED', url: 'https://c.com', navigationType: 'link' });
    const s = e.getState();
    const [a, b] = s.tabs['tab-1'].entries;
    expect(a.fromEntryId).toBeUndefined();
    expect(b.fromEntryId).toBe(a.id);
    expect(s.tabs['tab-2'].entries[0].fromEntryId).toBe(b.id);
  });

  it('after Back, a new visit comes from the page Back landed on', () => {
    const e = engine();
    e.dispatch({ type: 'NAVIGATED', url: 'https://a.com' });
    e.dispatch({ type: 'NAVIGATED', url: 'https://b.com' });
    e.dispatch({ type: 'BACK' });
    e.dispatch({ type: 'NAVIGATED', url: 'https://d.com', navigationType: 'link' });
    const [a, d] = e.getState().tabs['tab-1'].entries;
    expect(d.fromEntryId).toBe(a.id);
  });
});

describe('Visual History Map graph', () => {
  it('is empty with no visits', () => {
    const g = graphOf(engine());
    expect(g.sites).toEqual([]);
    expect(g.edges).toEqual([]);
    expect(g.visits).toBe(0);
  });

  it('one node per page, grouped by site, revisits counted', () => {
    const e = engine();
    e.dispatch({ type: 'NAVIGATED', url: 'https://a.com/x' });
    e.dispatch({ type: 'NAVIGATED', url: 'https://a.com/y', navigationType: 'link' });
    e.dispatch({ type: 'NAVIGATED', url: 'https://a.com/x#top', navigationType: 'link' });
    e.dispatch({ type: 'NAVIGATED', url: 'https://b.com', navigationType: 'address-bar' });
    const g = graphOf(e);
    expect(Object.keys(g.pages)).toHaveLength(3);
    expect(g.pages[key('https://a.com/x')].visits).toBe(2);
    expect(g.sites.map((s) => s.domain)).toEqual(['a.com', 'b.com']);
    expect(g.sites[0].pages[0]).toBe(key('https://a.com/x'));
    expect(g.pages[key('https://b.com/')].isCurrent).toBe(true);
  });

  it('edges are the navigations made, labelled by how', () => {
    const e = engine();
    e.dispatch({ type: 'NAVIGATED', url: 'https://a.com' });
    e.dispatch({ type: 'NAVIGATED', url: 'https://b.com', navigationType: 'link' });
    e.dispatch({ type: 'NAVIGATED', url: 'https://c.com', navigationType: 'address-bar' });
    e.dispatch({ type: 'TAB_CREATED', openerTabId: 'tab-1' });
    e.dispatch({ type: 'NAVIGATED', url: 'https://d.com', navigationType: 'link' });
    const g = graphOf(e);
    const edges = g.edges.map((x) => `${x.from}>${x.to}:${x.kind}`).sort();
    expect(edges).toEqual(
      [
        `${key('https://a.com/')}>${key('https://b.com/')}:link`,
        `${key('https://b.com/')}>${key('https://c.com/')}:typed`,
        `${key('https://c.com/')}>${key('https://d.com/')}:new-tab`,
      ].sort(),
    );
  });

  it('no edge between pages that merely share a site or were visited near in time', () => {
    const e = engine();
    e.dispatch({ type: 'NAVIGATED', url: 'https://a.com/1' });
    e.dispatch({ type: 'TAB_CREATED' }); // not opened from tab-1
    e.dispatch({ type: 'NAVIGATED', url: 'https://a.com/2' });
    expect(graphOf(e).edges).toEqual([]);
  });

  it('repeating a navigation counts it; a hash change is not one', () => {
    const e = engine();
    e.dispatch({ type: 'NAVIGATED', url: 'https://a.com' });
    e.dispatch({ type: 'NAVIGATED', url: 'https://b.com', navigationType: 'link' });
    // The archive keeps the first b.com visit after the tab discards it.
    const archived = allEntries(e.getState());
    e.dispatch({ type: 'BACK' });
    e.dispatch({ type: 'NAVIGATED', url: 'https://b.com', navigationType: 'link' });
    e.dispatch({ type: 'NAVIGATED', url: 'https://b.com/#x', navigationType: 'same-document' });
    const g = buildVisitGraph(mergeVisits(archived, e.getState()), e.getState());
    expect(g.edges).toHaveLength(1);
    expect(g.edges[0].count).toBe(2);
  });

  it('a range leaves out older visits and their edges', () => {
    const e = engine();
    e.dispatch({ type: 'NAVIGATED', url: 'https://a.com' });
    const cut = e.getState().tabs['tab-1'].entries[0].visitedAt + 1;
    e.dispatch({ type: 'NAVIGATED', url: 'https://b.com', navigationType: 'link' });
    const g = graphOf(e, cut);
    expect(Object.keys(g.pages)).toEqual([key('https://b.com/')]);
    expect(g.edges).toEqual([]);
  });

  it('rangeStart counts calendar days', () => {
    const now = new Date(2026, 11, 4, 15, 30).getTime();
    expect(rangeStart('today', now)).toBe(new Date(2026, 11, 4).getTime());
    expect(rangeStart('7d', now)).toBe(new Date(2026, 10, 28).getTime());
    expect(rangeStart('all', now)).toBe(0);
  });

  it('lays out every shown page, and only shown sites', () => {
    const e = engine();
    for (const u of ['https://a.com/1', 'https://a.com/2', 'https://b.com', 'https://c.com'])
      e.dispatch({ type: 'NAVIGATED', url: u, navigationType: 'link' });
    const g = graphOf(e);
    const all = layoutGraph(g, 10);
    expect(Object.keys(all.pages)).toHaveLength(4);
    expect(Object.keys(all.sites)).toHaveLength(3);
    const top = layoutGraph(g, 1);
    expect(top.shown.map((s) => s.domain)).toEqual(['a.com']);
    expect(Object.keys(top.pages)).toHaveLength(2);
    const same = layoutGraph(g, 10);
    expect(same.pages).toEqual(all.pages);
  });

  it('neighbours are the pages one navigation away', () => {
    const e = engine();
    for (const u of ['https://a.com', 'https://b.com', 'https://c.com'])
      e.dispatch({ type: 'NAVIGATED', url: u, navigationType: 'link' });
    const n = neighbours(graphOf(e), key('https://b.com/'));
    expect([...n].sort()).toEqual(
      [key('https://a.com/'), key('https://b.com/'), key('https://c.com/')].sort(),
    );
  });
});

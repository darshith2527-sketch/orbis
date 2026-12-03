import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BrowserEngine } from '../../src/main/engine/dispatcher';
import { fakeClock } from '../../src/main/engine/clock';
import { createInitialState } from '../../src/main/engine/state';
import { HistoryStore, seedCounters } from '../../src/main/persistence/history';
import { CLOSED_TAB, mergeVisits } from '../../src/renderer/lib/derive';

let dir: string;
let file: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'orbis-history-'));
  file = join(dir, 'history.json');
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const urls = (s: HistoryStore) =>
  s.list().map((v) => v.url.replace('https://', '').replace(/\/$/, ''));

describe('HistoryStore', () => {
  it('keeps visits from a closed tab', () => {
    const store = new HistoryStore(file);
    const e = new BrowserEngine(fakeClock());
    e.dispatch({ type: 'NAVIGATED', url: 'https://a.com' });
    e.dispatch({ type: 'TAB_CREATED' });
    e.dispatch({ type: 'NAVIGATED', url: 'https://b.com' });
    store.record(e.getState());
    e.dispatch({ type: 'TAB_CLOSED', tabId: 'tab-2' });
    store.record(e.getState());
    expect(urls(store).sort()).toEqual(['a.com', 'b.com']);
  });

  it('keeps a page dropped from a forward branch', () => {
    const store = new HistoryStore(file);
    const e = new BrowserEngine(fakeClock());
    for (const u of ['a', 'b', 'c']) {
      e.dispatch({ type: 'NAVIGATED', url: `https://${u}.com` });
      store.record(e.getState());
    }
    e.dispatch({ type: 'BACK' });
    e.dispatch({ type: 'NAVIGATED', url: 'https://d.com' }); // discards c
    store.record(e.getState());
    expect(urls(store).sort()).toEqual(['a.com', 'b.com', 'c.com', 'd.com']);
  });

  it('updates a visit in place when its title arrives, without duplicating it', () => {
    const store = new HistoryStore(file);
    const e = new BrowserEngine(fakeClock());
    e.dispatch({ type: 'NAVIGATED', url: 'https://a.com' });
    store.record(e.getState());
    e.dispatch({ type: 'TITLE_UPDATED', tabId: 'tab-1', title: 'Alpha' });
    expect(store.record(e.getState())).toBe(true);
    expect(store.record(e.getState())).toBe(false);
    expect(store.list().map((v) => v.title)).toEqual(['Alpha']);
  });

  it('survives a restart', () => {
    const store = new HistoryStore(file);
    const e = new BrowserEngine(fakeClock());
    e.dispatch({ type: 'NAVIGATED', url: 'https://a.com' });
    store.record(e.getState());
    expect(existsSync(file)).toBe(false); // debounced
    store.flush();
    const again = new HistoryStore(file);
    again.load();
    expect(urls(again)).toEqual(['a.com']);
  });

  it('keeps only the newest visits past the cap', () => {
    const store = new HistoryStore(file, Date.now, 1000, 2);
    const e = new BrowserEngine(fakeClock());
    for (const u of ['a', 'b', 'c']) e.dispatch({ type: 'NAVIGATED', url: `https://${u}.com` });
    store.record(e.getState());
    store.flush();
    const again = new HistoryStore(file);
    again.load();
    expect(urls(again)).toEqual(['c.com', 'b.com']);
  });

  it('sets aside an unreadable file and starts empty', () => {
    writeFileSync(file, '{"version":1,"visits":[');
    const store = new HistoryStore(file, () => 7);
    store.load();
    expect(store.list()).toEqual([]);
    expect(readdirSync(dir)).toContain('history.json.corrupt-7');
  });

  it('drops a malformed visit but keeps the rest', () => {
    const good = {
      id: 'entry-1',
      tabId: 'tab-1',
      url: 'https://a.com/',
      title: 'A',
      visitedAt: 1,
      navigationType: 'link',
    };
    writeFileSync(file, JSON.stringify({ version: 1, visits: [good, { id: 'entry-2', url: 5 }] }));
    const store = new HistoryStore(file);
    store.load();
    expect(store.list()).toEqual([good]);
  });
});

describe('fresh session after a restart', () => {
  it('starts counters above archived ids, so no visit is overwritten', () => {
    const store = new HistoryStore(file);
    const first = new BrowserEngine(fakeClock());
    first.dispatch({ type: 'NAVIGATED', url: 'https://old.com' });
    store.record(first.getState());

    // The session file is gone; the engine starts from scratch.
    const clock = fakeClock();
    const fresh = new BrowserEngine(
      clock,
      seedCounters(createInitialState(clock), store.maxSeqs()),
    );
    fresh.dispatch({ type: 'NAVIGATED', url: 'https://new.com' });
    store.record(fresh.getState());

    expect(urls(store).sort()).toEqual(['new.com', 'old.com']);
    expect(fresh.getState().log.every((r) => r.validation.ok)).toBe(true);
  });
});

describe('mergeVisits', () => {
  it('credits live entries to their tab and archived ones to a closed tab', () => {
    const e = new BrowserEngine(fakeClock());
    e.dispatch({ type: 'NAVIGATED', url: 'https://live.com' });
    const archived = [
      {
        id: 'entry-99',
        tabId: 'tab-1',
        url: 'https://gone.com/',
        title: 'Gone',
        visitedAt: 0,
        navigationType: 'link' as const,
      },
    ];
    const merged = mergeVisits(archived, e.getState());
    expect(merged.map((m) => [m.url, m.tabTitle])).toEqual([
      ['https://live.com/', e.getState().tabs['tab-1'].title],
      ['https://gone.com/', CLOSED_TAB],
    ]);
  });
});

describe('clearing history', () => {
  it('empties the archive and writes the cutoff to disk at once', () => {
    let t = 1000;
    const store = new HistoryStore(file, () => t);
    const e = new BrowserEngine(fakeClock());
    e.dispatch({ type: 'NAVIGATED', url: 'https://a.com' });
    store.record(e.getState());
    t = Number.MAX_SAFE_INTEGER - 1; // after every fake-clock visit
    store.clear();
    expect(store.list()).toEqual([]);
    const again = new HistoryStore(file);
    again.load();
    expect(again.list()).toEqual([]);
    expect(again.clearedBefore).toBe(t);
  });

  it('does not re-archive pages that open tabs still hold, but does archive new visits', () => {
    const clock = fakeClock();
    const store = new HistoryStore(file, () => clock.now());
    const e = new BrowserEngine(clock);
    e.dispatch({ type: 'NAVIGATED', url: 'https://old.com' });
    store.record(e.getState());
    store.clear();
    expect(store.record(e.getState())).toBe(false); // old.com is still in the tab
    e.dispatch({ type: 'NAVIGATED', url: 'https://new.com' });
    store.record(e.getState());
    expect(urls(store)).toEqual(['new.com']);
    expect(e.dispatch({ type: 'BACK' }).record.outcome).toBe('OK'); // tab keeps Back
  });

  it('mergeVisits hides live entries from before the cutoff', () => {
    const e = new BrowserEngine(fakeClock());
    e.dispatch({ type: 'NAVIGATED', url: 'https://old.com' });
    const cutoff = activeEntryTime(e);
    expect(mergeVisits([], e.getState(), cutoff)).toEqual([]);
    expect(mergeVisits([], e.getState(), cutoff - 1)).toHaveLength(1);
  });
});

function activeEntryTime(e: BrowserEngine): number {
  return e.getState().tabs['tab-1'].entries[0].visitedAt;
}

describe('duplicated tabs', () => {
  it('are not new visits: history keeps one visit per page actually opened', () => {
    const store = new HistoryStore(file);
    const e = new BrowserEngine(fakeClock());
    e.dispatch({ type: 'NAVIGATED', url: 'https://a.com' });
    e.dispatch({ type: 'NAVIGATED', url: 'https://b.com' });
    e.dispatch({ type: 'TAB_DUPLICATED', tabId: e.getState().activeTabId! });
    store.record(e.getState());
    expect(urls(store)).toEqual(['b.com', 'a.com']);

    // A page opened in the copy afterwards is a real visit.
    e.dispatch({ type: 'NAVIGATED', url: 'https://c.com' });
    store.record(e.getState());
    expect(urls(store)).toEqual(['c.com', 'b.com', 'a.com']);
  });
});

describe('a page that never loaded', () => {
  it('is forgotten as a visit', () => {
    const store = new HistoryStore(file);
    const e = new BrowserEngine(fakeClock());
    e.dispatch({ type: 'NAVIGATED', url: 'https://a.com' });
    e.dispatch({ type: 'NAVIGATED', url: 'https://slow.com' });
    store.record(e.getState());
    const slow = e.getState().tabs[e.getState().activeTabId!].entries[1].id;
    expect(store.forget(slow)).toBe(true);
    expect(urls(store)).toEqual(['a.com']);
    expect(store.forget(slow)).toBe(false);
  });
});

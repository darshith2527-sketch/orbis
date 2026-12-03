import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BrowserEngine } from '../../src/main/engine/dispatcher';
import { fakeClock } from '../../src/main/engine/clock';
import { activeTab } from '../../src/main/engine/state';
import { fromSnapshot, SessionStore, toSnapshot } from '../../src/main/persistence/session';
import type { BrowserState } from '../../src/shared/types';

/** Two tabs: tab-1 at B with C ahead, tab-2 opened from tab-1 and loading D. */
function browsed(): BrowserEngine {
  const e = new BrowserEngine(fakeClock());
  e.dispatch({ type: 'NAVIGATED', url: 'https://a.com' });
  e.dispatch({ type: 'NAVIGATED', url: 'https://b.com' });
  e.dispatch({ type: 'NAVIGATED', url: 'https://c.com' });
  e.dispatch({ type: 'BACK' });
  e.dispatch({ type: 'TAB_CREATED', openerTabId: 'tab-1' });
  e.dispatch({ type: 'NAVIGATED', url: 'https://d.com', navigationType: 'link' });
  e.dispatch({ type: 'NAVIGATION_FAILED', url: 'https://d.com', errorCode: -105 });
  return e;
}

const roundTrip = (s: BrowserState) => fromSnapshot(JSON.parse(JSON.stringify(toSnapshot(s, 1))));

describe('session snapshot', () => {
  it('round-trips tabs, paths, markers, order, relationships and counters', () => {
    const before = browsed().getState();
    const after = roundTrip(before)!;
    expect(after).not.toBeNull();
    expect(after.tabOrder).toEqual(before.tabOrder);
    expect(after.activeTabId).toBe(before.activeTabId);
    expect(after.relationships).toEqual(before.relationships);
    expect(after.nextTabSeq).toBe(before.nextTabSeq);
    expect(after.nextEntrySeq).toBe(before.nextEntrySeq);
    expect(after.tabs['tab-1'].entries.map((e) => e.url)).toEqual(
      before.tabs['tab-1'].entries.map((e) => e.url),
    );
    expect(after.tabs['tab-1'].currentIndex).toBe(1); // the forward branch survives
  });

  it('drops the log and per-load flags', () => {
    const after = roundTrip(browsed().getState())!;
    expect(after.log).toEqual([]);
    expect(after.nextLogSeq).toBe(1);
    for (const tab of Object.values(after.tabs)) {
      expect(tab.isLoading).toBe(false);
      expect(tab.loadError).toBeNull();
    }
  });

  it('a restored engine keeps navigating, with no id collisions', () => {
    const e = new BrowserEngine(fakeClock(), roundTrip(browsed().getState())!);
    const usedTabs = new Set(e.getState().tabOrder);
    const usedEntries = new Set(Object.values(e.getState().tabs).flatMap((t) => t.entries.map((x) => x.id)));

    const { record } = e.dispatch({ type: 'TAB_CREATED' });
    const newTab = record.detail!.tabId as string;
    e.dispatch({ type: 'NAVIGATED', url: 'https://e.com' });

    expect(usedTabs.has(newTab)).toBe(false);
    expect(usedEntries.has(activeTab(e.getState())!.entries[0].id)).toBe(false);
    expect(e.getState().log.every((r) => r.validation.ok)).toBe(true);

    e.dispatch({ type: 'TAB_SWITCHED', tabId: 'tab-1' });
    expect(e.dispatch({ type: 'FORWARD' }).record.outcome).toBe('OK');
  });

  it.each([
    ['not an object', 'nope'],
    ['wrong version', { ...toSnapshot(browsed().getState(), 1), version: 99 }],
    ['tabs is null', { ...toSnapshot(browsed().getState(), 1), tabs: null }],
    ['active tab missing', { ...toSnapshot(browsed().getState(), 1), activeTabId: 'tab-9' }],
    ['counter behind a used id', { ...toSnapshot(browsed().getState(), 1), nextTabSeq: 2 }],
    ['marker out of range', (() => {
      const s = toSnapshot(browsed().getState(), 1);
      s.tabs['tab-1'].currentIndex = 7;
      return s;
    })()],
  ])('refuses a snapshot with %s', (_name, raw) => {
    expect(fromSnapshot(raw)).toBeNull();
  });
});

describe('SessionStore', () => {
  let dir: string;
  let file: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'orbis-session-'));
    file = join(dir, 'session.json');
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('returns null on a first run', () => {
    expect(new SessionStore(file).load()).toBeNull();
  });

  it('flush writes what load reads back', () => {
    const store = new SessionStore(file, () => 1);
    store.schedule(browsed().getState());
    expect(existsSync(file)).toBe(false); // debounced
    store.flush();
    expect(new SessionStore(file).load()!.tabOrder).toEqual(['tab-1', 'tab-2']);
    expect(existsSync(`${file}.tmp`)).toBe(false);
  });

  it('flush with nothing queued writes nothing', () => {
    new SessionStore(file).flush();
    expect(existsSync(file)).toBe(false);
  });

  it.each([
    ['unparseable JSON', '{"version":1,'],
    ['a parseable but invalid state', JSON.stringify({ version: 1, tabs: {} })],
  ])('quarantines %s and starts fresh', (_name, contents) => {
    writeFileSync(file, contents);
    expect(new SessionStore(file, () => 42).load()).toBeNull();
    expect(existsSync(file)).toBe(false);
    expect(readdirSync(dir)).toContain('session.json.corrupt-42');
    expect(readFileSync(join(dir, 'session.json.corrupt-42'), 'utf8')).toBe(contents);
  });
});

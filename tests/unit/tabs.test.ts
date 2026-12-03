import { describe, expect, it } from 'vitest';
import { BrowserEngine } from '../../src/main/engine/dispatcher';
import { fakeClock } from '../../src/main/engine/clock';
import { activeTab } from '../../src/main/engine/state';

const engine = () => new BrowserEngine(fakeClock());

describe('opening tabs', () => {
  it('creates a tab with a fresh id, empty history and -1 marker, and activates it', () => {
    const e = engine();
    const { record } = e.dispatch({ type: 'TAB_CREATED' });
    const id = record.detail!.tabId as string;

    expect(e.getState().activeTabId).toBe(id);
    expect(e.getState().tabs[id].entries).toHaveLength(0);
    expect(e.getState().tabs[id].currentIndex).toBe(-1);
    expect(e.getState().tabOrder).toHaveLength(2);
  });

  it('never reuses an id after a close — the collision bug', () => {
    const e = engine();
    const a = e.dispatch({ type: 'TAB_CREATED' }).record.detail!.tabId as string;
    const b = e.dispatch({ type: 'TAB_CREATED' }).record.detail!.tabId as string;
    e.dispatch({ type: 'TAB_CLOSED', tabId: b });
    const c = e.dispatch({ type: 'TAB_CREATED' }).record.detail!.tabId as string;

    expect(new Set([a, b, c]).size).toBe(3);
    expect(c).not.toBe(b);
  });

  it('records a parent-child relationship and inserts beside the opener', () => {
    const e = engine();
    const parent = e.getState().activeTabId!;
    const child = e.dispatch({ type: 'TAB_CREATED', openerTabId: parent }).record.detail!
      .tabId as string;

    expect(e.getState().tabs[child].openerTabId).toBe(parent);
    expect(e.getState().relationships).toEqual([
      expect.objectContaining({ parentTabId: parent, childTabId: child }),
    ]);
    expect(e.getState().tabOrder.indexOf(child)).toBe(e.getState().tabOrder.indexOf(parent) + 1);
  });

  it('can open a background tab without stealing focus', () => {
    const e = engine();
    const before = e.getState().activeTabId;
    e.dispatch({ type: 'TAB_CREATED', activate: false });
    expect(e.getState().activeTabId).toBe(before);
  });
});

describe('independent per-tab history — the isolation requirement', () => {
  it('keeps each tab on its own path with its own marker', () => {
    const e = engine();
    const t1 = e.getState().activeTabId!;
    e.dispatch({ type: 'NAVIGATED', url: 'a.com' });
    e.dispatch({ type: 'NAVIGATED', url: 'b.com' });

    const t2 = e.dispatch({ type: 'TAB_CREATED' }).record.detail!.tabId as string;
    e.dispatch({ type: 'NAVIGATED', url: 'x.com' });

    expect(e.getState().tabs[t1].entries).toHaveLength(2);
    expect(e.getState().tabs[t2].entries).toHaveLength(1);

    e.dispatch({ type: 'TAB_SWITCHED', tabId: t1 });
    expect(activeTab(e.getState())!.id).toBe(t1);
    expect(activeTab(e.getState())!.currentIndex).toBe(1);

    // Back in tab 1 must land on a.com, never on tab 2's x.com.
    e.dispatch({ type: 'BACK' });
    expect(activeTab(e.getState())!.entries[activeTab(e.getState())!.currentIndex].url).toContain(
      'a.com',
    );
    expect(e.getState().tabs[t2].entries[0].url).toContain('x.com');
  });

  it('a refused Back in one tab does not disturb another tab', () => {
    const e = engine();
    const t1 = e.getState().activeTabId!;
    e.dispatch({ type: 'NAVIGATED', url: 'a.com' });
    e.dispatch({ type: 'NAVIGATED', url: 'b.com' });
    e.dispatch({ type: 'BACK' });

    const t2 = e.dispatch({ type: 'TAB_CREATED' }).record.detail!.tabId as string;
    const snapshot = structuredClone(e.getState().tabs[t1]);

    const { record } = e.dispatch({ type: 'BACK' });
    expect(record.reason).toBe('NO_PREVIOUS_PAGE');
    expect(e.getState().tabs[t1]).toEqual(snapshot);
    expect(e.getState().tabs[t2].entries).toHaveLength(0);
  });

  it('switching tabs changes nothing but the active pointer', () => {
    const e = engine();
    const t1 = e.getState().activeTabId!;
    e.dispatch({ type: 'NAVIGATED', url: 'a.com' });
    const t2 = e.dispatch({ type: 'TAB_CREATED' }).record.detail!.tabId as string;
    e.dispatch({ type: 'NAVIGATED', url: 'x.com' });

    const snap1 = structuredClone(e.getState().tabs[t1]);
    const snap2 = structuredClone(e.getState().tabs[t2]);

    e.dispatch({ type: 'TAB_SWITCHED', tabId: t1 });

    expect(e.getState().tabs[t1]).toEqual(snap1);
    expect(e.getState().tabs[t2]).toEqual(snap2);
    expect(e.getState().activeTabId).toBe(t1);
  });
});

describe('switching and closing', () => {
  it('refuses to switch to a tab that does not exist', () => {
    const e = engine();
    const before = e.getState().activeTabId;
    const { record } = e.dispatch({ type: 'TAB_SWITCHED', tabId: 'tab-999' });
    expect(record.reason).toBe('NO_SUCH_TAB');
    expect(e.getState().activeTabId).toBe(before);
  });

  it('hands the active slot to the tab that slid into position', () => {
    const e = engine();
    const t1 = e.getState().activeTabId!;
    const t2 = e.dispatch({ type: 'TAB_CREATED' }).record.detail!.tabId as string;
    const t3 = e.dispatch({ type: 'TAB_CREATED' }).record.detail!.tabId as string;

    e.dispatch({ type: 'TAB_SWITCHED', tabId: t2 });
    e.dispatch({ type: 'TAB_CLOSED', tabId: t2 });

    expect(e.getState().activeTabId).toBe(t3);
    expect(e.getState().tabOrder).toEqual([t1, t3]);
  });

  it('falls back to the new last tab when the rightmost tab is closed', () => {
    const e = engine();
    const t1 = e.getState().activeTabId!;
    const t2 = e.dispatch({ type: 'TAB_CREATED' }).record.detail!.tabId as string;
    e.dispatch({ type: 'TAB_CLOSED', tabId: t2 });
    expect(e.getState().activeTabId).toBe(t1);
  });

  it('closing an inactive tab leaves the active tab alone', () => {
    const e = engine();
    const t1 = e.getState().activeTabId!;
    const t2 = e.dispatch({ type: 'TAB_CREATED' }).record.detail!.tabId as string;
    e.dispatch({ type: 'TAB_SWITCHED', tabId: t1 });
    e.dispatch({ type: 'TAB_CLOSED', tabId: t2 });
    expect(e.getState().activeTabId).toBe(t1);
  });

  it('closing one tab does not corrupt the survivors', () => {
    const e = engine();
    const t1 = e.getState().activeTabId!;
    e.dispatch({ type: 'NAVIGATED', url: 'a.com' });
    e.dispatch({ type: 'NAVIGATED', url: 'b.com' });
    const snap1 = structuredClone(e.getState().tabs[t1]);

    const t2 = e.dispatch({ type: 'TAB_CREATED' }).record.detail!.tabId as string;
    e.dispatch({ type: 'NAVIGATED', url: 'x.com' });
    e.dispatch({ type: 'TAB_CLOSED', tabId: t2 });

    expect(e.getState().tabs[t1]).toEqual(snap1);
  });

  it('refuses to close the last remaining tab', () => {
    const e = engine();
    const only = e.getState().activeTabId!;
    const { record } = e.dispatch({ type: 'TAB_CLOSED', tabId: only });
    expect(record.reason).toBe('CANNOT_CLOSE_LAST_TAB');
    expect(e.getState().tabOrder).toHaveLength(1);
  });

  it('drops relationships that reference a closed tab', () => {
    const e = engine();
    const parent = e.getState().activeTabId!;
    const child = e.dispatch({ type: 'TAB_CREATED', openerTabId: parent }).record.detail!
      .tabId as string;
    expect(e.getState().relationships).toHaveLength(1);

    e.dispatch({ type: 'TAB_CLOSED', tabId: child });
    expect(e.getState().relationships).toHaveLength(0);
  });
});

describe('duplicating a tab', () => {
  const setup = () => {
    const e = engine();
    e.dispatch({ type: 'NAVIGATED', url: 'https://a.com' });
    e.dispatch({ type: 'NAVIGATED', url: 'https://b.com' });
    e.dispatch({ type: 'NAVIGATED', url: 'https://c.com' });
    e.dispatch({ type: 'BACK' });
    const source = e.getState().activeTabId!;
    e.dispatch({ type: 'TAB_CREATED' }); // a tab after it, so the copy's place shows
    e.dispatch({ type: 'TAB_SWITCHED', tabId: source });
    return { e, source };
  };

  it('copies the pages and the place in them, next to the original, and shows the copy', () => {
    const { e, source } = setup();
    const { record } = e.dispatch({ type: 'TAB_DUPLICATED', tabId: source });
    expect(record.outcome).toBe('OK');
    const id = record.detail!.tabId as string;
    const s = e.getState();
    const copy = s.tabs[id];

    expect(s.activeTabId).toBe(id);
    expect(s.tabOrder.indexOf(id)).toBe(s.tabOrder.indexOf(source) + 1);
    expect(copy.entries.map((x) => x.url)).toEqual(s.tabs[source].entries.map((x) => x.url));
    expect(copy.currentIndex).toBe(1);
    expect(copy.title).toBe(s.tabs[source].title);
    expect(copy.openerTabId).toBe(source);
  });

  it('gives the copies their own ids, marked as copies of the originals', () => {
    const { e, source } = setup();
    const id = e.dispatch({ type: 'TAB_DUPLICATED', tabId: source }).record.detail!.tabId as string;
    const s = e.getState();
    const originals = s.tabs[source].entries;
    const all = Object.values(s.tabs).flatMap((t) => t.entries.map((x) => x.id));

    expect(new Set(all).size).toBe(all.length);
    s.tabs[id].entries.forEach((x, i) => {
      expect(x.tabId).toBe(id);
      expect(x.copyOf).toBe(originals[i].id);
    });
  });

  it('keeps the two histories apart: Back in the copy leaves the original alone', () => {
    const { e, source } = setup();
    const id = e.dispatch({ type: 'TAB_DUPLICATED', tabId: source }).record.detail!.tabId as string;
    e.dispatch({ type: 'NAVIGATED', url: 'https://d.com' });

    expect(e.getState().tabs[id].entries.map((x) => x.url)).toEqual([
      'https://a.com/',
      'https://b.com/',
      'https://d.com/',
    ]);
    expect(e.getState().tabs[source].entries).toHaveLength(3);
    expect(e.getState().tabs[source].currentIndex).toBe(1);
    expect(e.getState().tabs[id].entries[2].copyOf).toBeUndefined();
  });

  it('a copy of a copy points at the first original', () => {
    const { e, source } = setup();
    const first = e.dispatch({ type: 'TAB_DUPLICATED', tabId: source }).record.detail!
      .tabId as string;
    const second = e.dispatch({ type: 'TAB_DUPLICATED', tabId: first }).record.detail!
      .tabId as string;
    const s = e.getState();
    expect(s.tabs[second].entries[0].copyOf).toBe(s.tabs[source].entries[0].id);
  });

  it('copies a tab with no page yet as another empty tab', () => {
    const e = engine();
    const blank = e.getState().activeTabId!;
    const id = e.dispatch({ type: 'TAB_DUPLICATED', tabId: blank }).record.detail!.tabId as string;
    expect(e.getState().tabs[id].currentIndex).toBe(-1);
    expect(e.getState().tabs[id].entries).toHaveLength(0);
  });

  it('refuses a tab that does not exist, changing nothing', () => {
    const e = engine();
    const before = e.getState().tabOrder.length;
    const { record } = e.dispatch({ type: 'TAB_DUPLICATED', tabId: 'tab-999' });
    expect(record.outcome).not.toBe('OK');
    expect(e.getState().tabOrder).toHaveLength(before);
  });
});

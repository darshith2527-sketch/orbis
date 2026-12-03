import { describe, expect, it } from 'vitest';
import { validate } from '../../src/main/engine/validator';
import { createInitialState } from '../../src/main/engine/state';
import { fakeClock } from '../../src/main/engine/clock';
import type { BrowserState } from '../../src/shared/types';

function base(): BrowserState {
  const s = createInitialState(fakeClock());
  const id = s.activeTabId!;
  s.tabs[id].entries = [
    {
      id: 'e1',
      tabId: id,
      url: 'https://a.com/',
      title: 'a.com',
      visitedAt: 1,
      navigationType: 'address-bar',
    },
    {
      id: 'e2',
      tabId: id,
      url: 'https://b.com/',
      title: 'b.com',
      visitedAt: 2,
      navigationType: 'address-bar',
    },
  ];
  s.tabs[id].currentIndex = 1;
  s.tabs[id].title = 'b.com';
  return s;
}

const ids = (s: BrowserState) => validate(s).failures.map((f) => f.id);

describe('the validator catches states the UI cannot produce', () => {
  it('passes a well-formed state', () => {
    const r = validate(base());
    expect(r.ok).toBe(true);
    expect(r.failures).toEqual([]);
    expect(r.checked).toBe(12);
  });

  it('I1 — a tab stored under the wrong key', () => {
    const s = base();
    s.tabs['wrong-key'] = s.tabs[s.activeTabId!];
    delete s.tabs[s.activeTabId!];
    s.tabOrder = ['wrong-key'];
    s.activeTabId = 'wrong-key';
    expect(ids(s)).toContain('I1');
  });

  it('I2 — activeTabId points at a tab that does not exist', () => {
    const s = base();
    s.activeTabId = 'tab-ghost';
    expect(ids(s)).toContain('I2');
  });

  it('I3 — a duplicate id in tabOrder', () => {
    const s = base();
    s.tabOrder = [s.activeTabId!, s.activeTabId!];
    expect(ids(s)).toContain('I3');
  });

  it('I3 — an orphaned id in tabOrder', () => {
    const s = base();
    s.tabOrder.push('tab-ghost');
    expect(ids(s)).toContain('I3');
  });

  it('I3 — a tab missing from tabOrder', () => {
    const s = base();
    s.tabs['tab-9'] = {
      ...s.tabs[s.activeTabId!],
      id: 'tab-9',
      entries: [],
      currentIndex: -1,
      title: 'New Tab',
    };
    expect(ids(s)).toContain('I3');
  });

  it('I4 — the marker past the end of the array', () => {
    const s = base();
    s.tabs[s.activeTabId!].currentIndex = 5;
    expect(ids(s)).toContain('I4');
  });

  it('I4 — a non -1 marker on an empty tab', () => {
    const s = base();
    const t = s.tabs[s.activeTabId!];
    t.entries = [];
    t.currentIndex = 0;
    expect(ids(s)).toContain('I4');
  });

  it('I5 — the displayed title disagrees with the current entry', () => {
    const s = base();
    s.tabs[s.activeTabId!].title = 'something else';
    expect(ids(s)).toContain('I5');
  });

  it('I6 — an entry with an empty URL', () => {
    const s = base();
    s.tabs[s.activeTabId!].entries[0].url = '';
    expect(ids(s)).toContain('I6');
  });

  it('I6 — an entry filed under the wrong tab', () => {
    const s = base();
    s.tabs[s.activeTabId!].entries[0].tabId = 'tab-other';
    expect(ids(s)).toContain('I6');
  });

  it('I10 — a relationship referencing a closed tab', () => {
    const s = base();
    s.relationships.push({ parentTabId: s.activeTabId!, childTabId: 'tab-gone', createdAt: 1 });
    expect(ids(s)).toContain('I10');
  });

  it('I10 — the zero-tab state', () => {
    const s = base();
    s.tabs = {};
    s.tabOrder = [];
    s.activeTabId = null;
    expect(ids(s)).toContain('I10');
  });
});

describe('transitional invariants', () => {
  it('I7 — a NAVIGATED that left the marker off the end', () => {
    const prev = base();
    const next = structuredClone(prev);
    const t = next.tabs[next.activeTabId!];
    t.entries.push({
      id: 'e3',
      tabId: t.id,
      url: 'https://c.com/',
      title: 'c.com',
      visitedAt: 3,
      navigationType: 'address-bar',
    });
    // The bug: appended but did not move the marker.
    const r = validate(next, { previous: prev, action: 'NAVIGATED' });
    expect(r.failures.map((f) => f.id)).toContain('I7');
  });

  it('I8 — a BACK that changed the history length', () => {
    const prev = base();
    const next = structuredClone(prev);
    const t = next.tabs[next.activeTabId!];
    t.entries.pop();
    t.currentIndex = 0;
    t.title = t.entries[0].title;
    const r = validate(next, { previous: prev, action: 'BACK' });
    expect(r.failures.map((f) => f.id)).toContain('I8');
  });

  it('I9 — an action that altered an unrelated tab', () => {
    const prev = base();
    prev.tabs['tab-2'] = {
      id: 'tab-2',
      title: 'x.com',
      createdAt: 1,
      isLoading: false,
      currentIndex: 0,
      workspaceId: 'ws-1',
      entries: [
        {
          id: 'x1',
          tabId: 'tab-2',
          url: 'https://x.com/',
          title: 'x.com',
          visitedAt: 1,
          navigationType: 'address-bar',
        },
      ],
    };
    prev.tabOrder.push('tab-2');

    const next = structuredClone(prev);
    next.tabs['tab-2'].entries = [];
    next.tabs['tab-2'].currentIndex = -1;
    next.tabs['tab-2'].title = 'New Tab';

    const r = validate(next, { previous: prev, action: 'BACK', actedTabId: next.activeTabId });
    expect(r.failures.map((f) => f.id)).toContain('I9');
  });

  it('skips transitional checks when there is no previous state', () => {
    const r = validate(base(), {});
    expect(r.ok).toBe(true);
  });
});

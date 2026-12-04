import { beforeEach, describe, expect, it } from 'vitest';
import { BrowserEngine } from '../../src/main/engine/dispatcher';
import { fakeClock } from '../../src/main/engine/clock';
import { activeTab, canGoBack, canGoForward, currentEntry } from '../../src/main/engine/state';

function engine() {
  return new BrowserEngine(fakeClock());
}

const urlsOf = (e: BrowserEngine) =>
  activeTab(e.getState())!.entries.map((x) => x.url.replace('https://', '').replace(/\/$/, ''));

describe('a fresh tab', () => {
  let e: BrowserEngine;
  beforeEach(() => {
    e = engine();
  });

  it('has one tab, no entries, and the -1 marker', () => {
    const t = activeTab(e.getState())!;
    expect(e.getState().tabOrder).toHaveLength(1);
    expect(t.entries).toHaveLength(0);
    expect(t.currentIndex).toBe(-1);
  });

  it('cannot go back or forward', () => {
    const t = activeTab(e.getState());
    expect(canGoBack(t)).toBe(false);
    expect(canGoForward(t)).toBe(false);
  });

  it('refuses Back without changing state', () => {
    const before = structuredClone(activeTab(e.getState()));
    const { record } = e.dispatch({ type: 'BACK' });
    expect(record.outcome).toBe('REFUSED');
    expect(record.reason).toBe('NO_PREVIOUS_PAGE');
    expect(record.validation.ok).toBe(true);
    expect(activeTab(e.getState())).toEqual(before);
  });

  it('refuses Forward on an empty tab', () => {
    const { record } = e.dispatch({ type: 'FORWARD' });
    expect(record.reason).toBe('NO_FORWARD_PAGE');
  });
});

describe('visiting', () => {
  it('appends in order and moves the marker to the end', () => {
    const e = engine();
    e.dispatch({ type: 'NAVIGATED', url: 'a.com' });
    e.dispatch({ type: 'NAVIGATED', url: 'b.com' });
    e.dispatch({ type: 'NAVIGATED', url: 'c.com' });
    expect(urlsOf(e)).toEqual(['a.com', 'b.com', 'c.com']);
    expect(activeTab(e.getState())!.currentIndex).toBe(2);
  });

  it('refuses an invalid URL and records nothing in history', () => {
    const e = engine();
    const { record } = e.dispatch({ type: 'NAVIGATED', url: 'hello world' });
    expect(record.outcome).toBe('REFUSED');
    expect(record.reason).toBe('INVALID_URL');
    expect(activeTab(e.getState())!.entries).toHaveLength(0);
  });

  it('treats a repeat visit as a distinct entry (no deduplication)', () => {
    const e = engine();
    e.dispatch({ type: 'NAVIGATED', url: 'a.com' });
    e.dispatch({ type: 'NAVIGATED', url: 'b.com' });
    e.dispatch({ type: 'NAVIGATED', url: 'a.com' });
    expect(urlsOf(e)).toEqual(['a.com', 'b.com', 'a.com']);
    const t = activeTab(e.getState())!;
    expect(t.currentIndex).toBe(2);
    // Back must have somewhere to go: the whole point of not deduplicating.
    expect(canGoBack(t)).toBe(true);
    expect(t.entries[0].visitedAt).not.toBe(t.entries[2].visitedAt);
  });
});

describe('Back and Forward', () => {
  it('move the marker without removing entries', () => {
    const e = engine();
    for (const u of ['a.com', 'b.com', 'c.com']) e.dispatch({ type: 'NAVIGATED', url: u });

    e.dispatch({ type: 'BACK' });
    expect(activeTab(e.getState())!.currentIndex).toBe(1);
    expect(activeTab(e.getState())!.entries).toHaveLength(3);

    e.dispatch({ type: 'FORWARD' });
    expect(activeTab(e.getState())!.currentIndex).toBe(2);
    expect(activeTab(e.getState())!.entries).toHaveLength(3);
  });

  it('refuses Forward at the newest entry', () => {
    const e = engine();
    e.dispatch({ type: 'NAVIGATED', url: 'a.com' });
    const { record } = e.dispatch({ type: 'FORWARD' });
    expect(record.reason).toBe('NO_FORWARD_PAGE');
  });

  it('refuses Back at the first entry', () => {
    const e = engine();
    e.dispatch({ type: 'NAVIGATED', url: 'a.com' });
    const { record } = e.dispatch({ type: 'BACK' });
    expect(record.reason).toBe('NO_PREVIOUS_PAGE');
  });

  it('survives a long Back/Forward walk and returns to where it started', () => {
    const e = engine();
    for (const u of ['a.com', 'b.com', 'c.com', 'd.com']) e.dispatch({ type: 'NAVIGATED', url: u });
    e.dispatch({ type: 'BACK' });
    e.dispatch({ type: 'BACK' });
    e.dispatch({ type: 'BACK' });
    e.dispatch({ type: 'FORWARD' });
    e.dispatch({ type: 'FORWARD' });
    e.dispatch({ type: 'FORWARD' });
    expect(activeTab(e.getState())!.currentIndex).toBe(3);
    expect(urlsOf(e)).toEqual(['a.com', 'b.com', 'c.com', 'd.com']);
  });
});

describe('forward-history replacement — the mandatory requirement', () => {
  it('discards everything after the marker on a new visit', () => {
    const e = engine();
    for (const u of ['a.com', 'b.com', 'c.com', 'd.com']) e.dispatch({ type: 'NAVIGATED', url: u });

    e.dispatch({ type: 'BACK' });
    e.dispatch({ type: 'BACK' });
    expect(activeTab(e.getState())!.currentIndex).toBe(1);

    const { record } = e.dispatch({ type: 'NAVIGATED', url: 'e.com' });

    expect(urlsOf(e)).toEqual(['a.com', 'b.com', 'e.com']);
    expect(activeTab(e.getState())!.currentIndex).toBe(2);
    expect(canGoForward(activeTab(e.getState()))).toBe(false);
    expect(record.detail?.discardedCount).toBe(2);
    expect(record.validation.ok).toBe(true);
  });

  it('matches the A -> B -> C, Back, visit D example exactly', () => {
    const e = engine();
    for (const u of ['a.com', 'b.com', 'c.com']) e.dispatch({ type: 'NAVIGATED', url: u });
    e.dispatch({ type: 'BACK' });
    e.dispatch({ type: 'NAVIGATED', url: 'd.com' });

    expect(urlsOf(e)).toEqual(['a.com', 'b.com', 'd.com']);
    expect(canGoForward(activeTab(e.getState()))).toBe(false);
  });

  it('reports discardedCount 0 when the marker was already last', () => {
    const e = engine();
    e.dispatch({ type: 'NAVIGATED', url: 'a.com' });
    const { record } = e.dispatch({ type: 'NAVIGATED', url: 'b.com' });
    expect(record.detail?.discardedCount).toBe(0);
  });

  it('cannot resurrect a discarded branch by re-visiting its URL', () => {
    const e = engine();
    for (const u of ['a.com', 'b.com', 'c.com']) e.dispatch({ type: 'NAVIGATED', url: u });
    e.dispatch({ type: 'BACK' });
    e.dispatch({ type: 'NAVIGATED', url: 'd.com' });
    e.dispatch({ type: 'NAVIGATED', url: 'c.com' });
    // c.com is a brand new entry at the end, not the old one restored.
    expect(urlsOf(e)).toEqual(['a.com', 'b.com', 'd.com', 'c.com']);
    expect(activeTab(e.getState())!.currentIndex).toBe(3);
  });
});

describe('navigation policies for non-address-bar sources', () => {
  it('reload makes no history change at all', () => {
    const e = engine();
    e.dispatch({ type: 'NAVIGATED', url: 'a.com' });
    e.dispatch({ type: 'NAVIGATED', url: 'b.com' });
    e.dispatch({ type: 'BACK' });
    const before = structuredClone(activeTab(e.getState())!);

    const { record } = e.dispatch({ type: 'RELOADED' });

    expect(record.outcome).toBe('OK');
    const after = activeTab(e.getState())!;
    expect(after.entries).toHaveLength(before.entries.length);
    expect(after.currentIndex).toBe(before.currentIndex);
    // Crucially, reload did not truncate the forward branch.
    expect(canGoForward(after)).toBe(true);
  });

  it('a redirect replaces the current entry instead of appending', () => {
    const e = engine();
    e.dispatch({ type: 'NAVIGATED', url: 'a.com' });
    e.dispatch({ type: 'REDIRECTED', url: 'b.com' });

    const t = activeTab(e.getState())!;
    expect(t.entries).toHaveLength(1);
    expect(currentEntry(t)!.url).toContain('b.com');
    expect(currentEntry(t)!.navigationType).toBe('redirect');
    expect(canGoBack(t)).toBe(false);
  });

  it('a failed navigation leaves history untouched and is logged', () => {
    const e = engine();
    e.dispatch({ type: 'NAVIGATED', url: 'a.com' });
    const before = structuredClone(activeTab(e.getState())!);

    const { record } = e.dispatch({
      type: 'NAVIGATION_FAILED',
      url: 'https://nope.invalid/',
      errorCode: -105,
    });

    expect(record.action).toBe('NAVIGATION_FAILED');
    expect(record.outcome).toBe('OK');
    const after = activeTab(e.getState())!;
    expect(after.entries).toEqual(before.entries);
    expect(after.currentIndex).toBe(before.currentIndex);
  });

  it('records a link navigation as a real entry that truncates forward history', () => {
    const e = engine();
    for (const u of ['a.com', 'b.com', 'c.com']) e.dispatch({ type: 'NAVIGATED', url: u });
    e.dispatch({ type: 'BACK' });
    e.dispatch({ type: 'NAVIGATED', url: 'd.com', navigationType: 'link' });

    expect(urlsOf(e)).toEqual(['a.com', 'b.com', 'd.com']);
    expect(currentEntry(activeTab(e.getState())!)!.navigationType).toBe('link');
  });

  it('keeps the tab title in step with the current entry after a title update', () => {
    const e = engine();
    e.dispatch({ type: 'NAVIGATED', url: 'a.com' });
    const tabId = e.getState().activeTabId!;
    e.dispatch({ type: 'TITLE_UPDATED', tabId, title: 'Real Page Title' });

    const t = activeTab(e.getState())!;
    expect(t.title).toBe('Real Page Title');
    expect(currentEntry(t)!.title).toBe('Real Page Title');
  });
});

describe('loading state', () => {
  // Regression: isLoading used to clear only on a title update, so a reload of
  // an unchanged page left the spinner and Stop button up forever.
  it('clears on LOAD_STOPPED after a reload that changes no title, leaving history intact', () => {
    const e = engine();
    e.dispatch({ type: 'NAVIGATED', url: 'a.com' });
    e.dispatch({ type: 'NAVIGATED', url: 'b.com' });
    e.dispatch({ type: 'BACK' });
    const tabId = e.getState().activeTabId!;
    e.dispatch({ type: 'TITLE_UPDATED', tabId, title: 'A' });
    e.dispatch({ type: 'RELOADED' });
    expect(activeTab(e.getState())!.isLoading).toBe(true);

    const { record } = e.dispatch({ type: 'LOAD_STOPPED', tabId });

    const t = activeTab(e.getState())!;
    expect(record.outcome).toBe('OK');
    expect(t.isLoading).toBe(false);
    expect(urlsOf(e)).toEqual(['a.com', 'b.com']);
    expect(t.currentIndex).toBe(0);
  });

  it('stays on when the title arrives before the page has finished loading', () => {
    const e = engine();
    e.dispatch({ type: 'NAVIGATED', url: 'a.com' });
    const tabId = e.getState().activeTabId!;
    expect(activeTab(e.getState())!.isLoading).toBe(true);
    e.dispatch({ type: 'TITLE_UPDATED', tabId, title: 'A' });
    expect(activeTab(e.getState())!.isLoading).toBe(true);
    e.dispatch({ type: 'LOAD_STOPPED', tabId });
    expect(activeTab(e.getState())!.isLoading).toBe(false);
  });

  it('refuses LOAD_STOPPED for a tab that does not exist', () => {
    const e = engine();
    const { record } = e.dispatch({ type: 'LOAD_STOPPED', tabId: 'no-such-tab' });
    expect(record.outcome).toBe('REFUSED');
  });
});

describe('load errors', () => {
  function failed() {
    const e = engine();
    e.dispatch({ type: 'NAVIGATED', url: 'a.com' });
    e.dispatch({ type: 'NAVIGATED', url: 'b.com' });
    e.dispatch({
      type: 'NAVIGATION_FAILED',
      url: 'https://b.com/',
      errorCode: '-102 ERR_CONNECTION_REFUSED',
    });
    return e;
  }

  it('records the failure on the tab and leaves history untouched', () => {
    const e = failed();
    const t = activeTab(e.getState())!;
    expect(t.loadError).toEqual({ url: 'https://b.com/', code: '-102 ERR_CONNECTION_REFUSED' });
    expect(t.isLoading).toBe(false);
    expect(urlsOf(e)).toEqual(['a.com', 'b.com']);
    expect(t.currentIndex).toBe(1);
  });

  it('survives the did-stop-loading that Chromium fires after a failure', () => {
    const e = failed();
    e.dispatch({ type: 'LOAD_STOPPED', tabId: e.getState().activeTabId! });
    expect(activeTab(e.getState())!.loadError).not.toBeNull();
  });

  it.each([
    ['a new visit', { type: 'NAVIGATED', url: 'c.com' } as const],
    ['Back', { type: 'BACK' } as const],
    ['Reload', { type: 'RELOADED' } as const],
  ])('is cleared by %s', (_name, action) => {
    const e = failed();
    e.dispatch(action);
    expect(activeTab(e.getState())!.loadError ?? null).toBeNull();
  });
});

describe('a load that never arrived (Stop, or replaced by another navigation)', () => {
  const B = 'https://a.com';
  const setup = () => {
    const e = new BrowserEngine(fakeClock());
    for (const p of ['/a', '/b', '/d']) e.dispatch({ type: 'NAVIGATED', url: B + p });
    return e;
  };
  const tab = (e: BrowserEngine) => activeTab(e.getState())!;
  const paths = (e: BrowserEngine) => tab(e).entries.map((x) => new URL(x.url).pathname);
  const last = (e: BrowserEngine) => tab(e).entries.at(-1)!.id;

  it('Stop on a new page removes it; the page still on screen is current again', () => {
    const e = setup();
    e.dispatch({ type: 'NAVIGATED', url: `${B}/slow` });
    const slow = last(e);
    const { record } = e.dispatch({ type: 'NAVIGATION_ABORTED', tabId: tab(e).id, entryId: slow });
    expect(record.outcome).toBe('OK');
    expect(record.validation.ok).toBe(true);
    expect(paths(e)).toEqual(['/a', '/b', '/d']);
    expect(tab(e).currentIndex).toBe(2);
    expect(tab(e).title).toBe(tab(e).entries[2].title);
    expect(tab(e).isLoading).toBe(false);
  });

  it('Stop on a page typed over a forward branch brings the branch back', () => {
    const e = setup();
    e.dispatch({ type: 'BACK' });
    e.dispatch({ type: 'BACK' }); // on /a, with /b and /d ahead
    const forward = tab(e).entries.slice(1);
    e.dispatch({ type: 'NAVIGATED', url: `${B}/slow` });
    expect(paths(e)).toEqual(['/a', '/slow']);
    const { record } = e.dispatch({
      type: 'NAVIGATION_ABORTED',
      tabId: tab(e).id,
      entryId: last(e),
      restoreForward: forward,
    });
    expect(record.validation.ok).toBe(true);
    expect(paths(e)).toEqual(['/a', '/b', '/d']);
    expect(tab(e).currentIndex).toBe(0);
    expect(e.dispatch({ type: 'FORWARD' }).record.outcome).toBe('OK');
  });

  it('a page replaced before it arrived does not bring back the branch it cut', () => {
    const e = setup();
    e.dispatch({ type: 'BACK' });
    const forward = tab(e).entries.slice(2);
    e.dispatch({ type: 'NAVIGATED', url: `${B}/slow` });
    const slow = last(e);
    e.dispatch({ type: 'NAVIGATED', url: `${B}/e` });
    e.dispatch({
      type: 'NAVIGATION_ABORTED',
      tabId: tab(e).id,
      entryId: slow,
      restoreForward: forward,
    });
    expect(paths(e)).toEqual(['/a', '/b', '/e']);
  });

  it('a page replaced by a newer one before it arrived is removed from behind it', () => {
    const e = setup();
    e.dispatch({ type: 'NAVIGATED', url: `${B}/slow` });
    const slow = last(e);
    e.dispatch({ type: 'NAVIGATED', url: `${B}/e` });
    e.dispatch({ type: 'NAVIGATION_ABORTED', tabId: tab(e).id, entryId: slow });
    expect(paths(e)).toEqual(['/a', '/b', '/d', '/e']);
    expect(tab(e).currentIndex).toBe(3);
  });

  it('a page left by Back before it arrived is removed; the marker stays put', () => {
    const e = setup();
    e.dispatch({ type: 'NAVIGATED', url: `${B}/slow` });
    const slow = last(e);
    e.dispatch({ type: 'BACK' });
    e.dispatch({ type: 'NAVIGATION_ABORTED', tabId: tab(e).id, entryId: slow });
    expect(paths(e)).toEqual(['/a', '/b', '/d']);
    expect(tab(e).currentIndex).toBe(2);
  });

  it('the first page of a tab, stopped, leaves an empty tab', () => {
    const e = new BrowserEngine(fakeClock());
    e.dispatch({ type: 'NAVIGATED', url: `${B}/slow` });
    e.dispatch({ type: 'NAVIGATION_ABORTED', tabId: tab(e).id, entryId: last(e) });
    expect(tab(e).entries).toHaveLength(0);
    expect(tab(e).currentIndex).toBe(-1);
    expect(tab(e).title).toBe('New Tab');
  });

  it('a stopped Back returns the marker to the page it left', () => {
    const e = setup();
    const leaving = tab(e).entries[2].id;
    e.dispatch({ type: 'BACK' });
    const target = tab(e).entries[1].id;
    e.dispatch({
      type: 'NAVIGATION_ABORTED',
      tabId: tab(e).id,
      entryId: target,
      returnToEntryId: leaving,
    });
    expect(paths(e)).toEqual(['/a', '/b', '/d']);
    expect(tab(e).currentIndex).toBe(2);
  });

  it('a stopped Back changes nothing once the marker has moved on', () => {
    const e = setup();
    const leaving = tab(e).entries[2].id;
    e.dispatch({ type: 'BACK' });
    const target = tab(e).entries[1].id;
    e.dispatch({ type: 'BACK' }); // a second Back replaced the first
    const { record } = e.dispatch({
      type: 'NAVIGATION_ABORTED',
      tabId: tab(e).id,
      entryId: target,
      returnToEntryId: leaving,
    });
    expect(record.detail?.changed).toBe(false);
    expect(tab(e).currentIndex).toBe(0);
  });

  it('an entry already gone changes nothing', () => {
    const e = setup();
    const { record } = e.dispatch({
      type: 'NAVIGATION_ABORTED',
      tabId: tab(e).id,
      entryId: 'entry-999',
    });
    expect(record.outcome).toBe('OK');
    expect(record.detail?.changed).toBe(false);
    expect(paths(e)).toEqual(['/a', '/b', '/d']);
  });

  it('refuses a tab that does not exist', () => {
    const e = setup();
    const { record } = e.dispatch({
      type: 'NAVIGATION_ABORTED',
      tabId: 'tab-99',
      entryId: 'entry-1',
    });
    expect(record.outcome).not.toBe('OK');
  });
});

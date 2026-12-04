import { describe, expect, it } from 'vitest';
import { BrowserEngine } from '../../src/main/engine/dispatcher';
import { fakeClock } from '../../src/main/engine/clock';
import { canBackToStart } from '../../src/renderer/lib/destinations';
import { isSameEntryVisit } from '../../src/main/engine/navigation';

const engine = () => new BrowserEngine(fakeClock());
const tab = (e: BrowserEngine) => e.getState().tabs[e.getState().activeTabId!];
const urls = (e: BrowserEngine) => tab(e).entries.map((x) => x.url);

describe('a page changing its own address in place (URL_REPLACED)', () => {
  it('updates the current entry without adding one', () => {
    const e = engine();
    e.dispatch({ type: 'NAVIGATED', url: 'https://www.youtube.com' });
    const id = tab(e).entries[0].id;
    const { record } = e.dispatch({
      type: 'URL_REPLACED',
      tabId: 'tab-1',
      url: 'https://www.youtube.com/?themeRefresh=1',
    });
    expect(record.outcome).toBe('OK');
    expect(record.validation.ok).toBe(true);
    expect(urls(e)).toEqual(['https://www.youtube.com/?themeRefresh=1']);
    expect(tab(e).entries[0].id).toBe(id);
    expect(tab(e).currentIndex).toBe(0);
  });

  it("YouTube's home page, however often it rewrites its address, is still the tab's first page, so Back goes to the Start page", () => {
    const e = engine();
    e.dispatch({ type: 'NAVIGATED', url: 'https://www.youtube.com' });
    for (const u of [
      'https://www.youtube.com/',
      'https://www.youtube.com/?themeRefresh=1',
      'https://www.youtube.com/',
    ]) {
      e.dispatch({ type: 'URL_REPLACED', tabId: 'tab-1', url: u });
    }
    expect(tab(e).entries).toHaveLength(1);
    expect(canBackToStart(tab(e), 'web', e.getState().tabs)).toBe(true);
    expect(e.getState().log.every((r) => r.validation.ok)).toBe(true);
  });

  it('keeps the pages ahead, and Back and Forward still step through real pages', () => {
    const e = engine();
    e.dispatch({ type: 'NAVIGATED', url: 'https://a.com' });
    e.dispatch({ type: 'NAVIGATED', url: 'https://b.com', navigationType: 'link' });
    e.dispatch({ type: 'BACK' });
    e.dispatch({ type: 'URL_REPLACED', tabId: 'tab-1', url: 'https://a.com/home' });
    expect(urls(e)).toEqual(['https://a.com/home', 'https://b.com/']);
    expect(tab(e).currentIndex).toBe(0);
    expect(e.dispatch({ type: 'FORWARD' }).record.outcome).toBe('OK');
    expect(tab(e).currentIndex).toBe(1);
  });

  it('applies to a background tab too, leaving the active one alone', () => {
    const e = engine();
    e.dispatch({ type: 'NAVIGATED', url: 'https://a.com' });
    e.dispatch({ type: 'TAB_CREATED' });
    e.dispatch({ type: 'NAVIGATED', url: 'https://b.com' });
    e.dispatch({ type: 'URL_REPLACED', tabId: 'tab-1', url: 'https://a.com/x' });
    const s = e.getState();
    expect(s.tabs['tab-1'].entries.map((x) => x.url)).toEqual(['https://a.com/x']);
    expect(s.tabs['tab-2'].entries.map((x) => x.url)).toEqual(['https://b.com/']);
    expect(s.activeTabId).toBe('tab-2');
    expect(s.log.every((r) => r.validation.ok)).toBe(true);
  });

  it('is refused for an empty tab, a missing tab or a bad address', () => {
    const e = engine();
    expect(
      e.dispatch({ type: 'URL_REPLACED', tabId: 'tab-1', url: 'https://a.com' }).record.reason,
    ).toBe('EMPTY_TAB');
    expect(
      e.dispatch({ type: 'URL_REPLACED', tabId: 'tab-9', url: 'https://a.com' }).record.reason,
    ).toBe('NO_SUCH_TAB');
    e.dispatch({ type: 'NAVIGATED', url: 'https://a.com' });
    expect(
      e.dispatch({ type: 'URL_REPLACED', tabId: 'tab-1', url: 'javascript:alert(1)' }).record
        .reason,
    ).toBe('INVALID_URL');
  });
});

describe('a visit from the Start page that Back reached', () => {
  it('starts the tab path over, so Back from it returns to the Start page', () => {
    const e = new BrowserEngine(fakeClock());
    e.dispatch({ type: 'NAVIGATED', url: 'https://github.com' });
    e.dispatch({ type: 'NAVIGATED', url: 'https://example.com' });
    e.dispatch({ type: 'BACK' });
    // Back again from index 0 is the interface's Start page; the engine stays at 0.
    const { record } = e.dispatch({
      type: 'NAVIGATED',
      url: 'https://youtube.com',
      fromStart: true,
    });
    expect(record.outcome).toBe('OK');
    expect(record.validation.ok).toBe(true);
    expect(record.detail?.discardedCount).toBe(2);
    const t = e.getState().tabs['tab-1'];
    expect(t.entries.map((x) => x.url)).toEqual(['https://youtube.com/']);
    expect(t.currentIndex).toBe(0);
    expect(t.entries[0].fromEntryId).toBeUndefined();
  });

  it('stopped before it arrives, the whole old path comes back at its first page', () => {
    const e = new BrowserEngine(fakeClock());
    e.dispatch({ type: 'NAVIGATED', url: 'https://github.com' });
    e.dispatch({ type: 'NAVIGATED', url: 'https://example.com' });
    e.dispatch({ type: 'BACK' });
    const old = e.getState().tabs['tab-1'].entries;
    e.dispatch({ type: 'NAVIGATED', url: 'https://youtube.com', fromStart: true });
    const entryId = e.getState().tabs['tab-1'].entries[0].id;
    const { record } = e.dispatch({
      type: 'NAVIGATION_ABORTED',
      tabId: 'tab-1',
      entryId,
      restoreForward: old,
    });
    expect(record.validation.ok).toBe(true);
    const t = e.getState().tabs['tab-1'];
    expect(t.entries.map((x) => x.url)).toEqual(['https://github.com/', 'https://example.com/']);
    expect(t.currentIndex).toBe(0);
  });

  it('without the flag, a visit keeps the pages before it', () => {
    const e = new BrowserEngine(fakeClock());
    e.dispatch({ type: 'NAVIGATED', url: 'https://github.com' });
    e.dispatch({ type: 'NAVIGATED', url: 'https://youtube.com' });
    expect(e.getState().tabs['tab-1'].entries).toHaveLength(2);
  });
});

describe('opening the page the tab already shows', () => {
  it('is the same entry, whatever form the address is typed in', () => {
    const e = engine();
    e.dispatch({ type: 'NAVIGATED', url: 'https://github.com' });
    expect(isSameEntryVisit(tab(e), 'https://github.com/')).toBe(true);
    expect(isSameEntryVisit(tab(e), 'github.com')).toBe(true);
  });

  it('is not the same entry for another page, a hash, an empty tab or bad input', () => {
    const e = engine();
    expect(isSameEntryVisit(tab(e), 'https://github.com')).toBe(false);
    e.dispatch({ type: 'NAVIGATED', url: 'https://github.com' });
    expect(isSameEntryVisit(tab(e), 'https://github.com/about')).toBe(false);
    expect(isSameEntryVisit(tab(e), 'https://github.com/#top')).toBe(false);
    expect(isSameEntryVisit(tab(e), 'javascript:alert(1)')).toBe(false);
    expect(isSameEntryVisit(null, 'https://github.com')).toBe(false);
  });

  it('reloading instead keeps the path, its forward branch and every invariant', () => {
    const e = engine();
    e.dispatch({ type: 'NAVIGATED', url: 'https://github.com' });
    e.dispatch({ type: 'NAVIGATED', url: 'https://example.com' });
    e.dispatch({ type: 'BACK' });
    expect(isSameEntryVisit(tab(e), 'github.com')).toBe(true);
    const { record } = e.dispatch({ type: 'RELOADED' });
    expect(record.validation.ok).toBe(true);
    expect(urls(e)).toEqual(['https://github.com/', 'https://example.com/']);
    expect(tab(e).currentIndex).toBe(0);
  });
});

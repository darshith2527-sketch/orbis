import { describe, expect, it } from 'vitest';
import { BrowserEngine } from '../../src/main/engine/dispatcher';
import { fakeClock } from '../../src/main/engine/clock';
import type { Bookmark, HistoryEntry } from '../../src/shared/types';
import {
  RESULT_LIMIT,
  searchCommands,
  type CommandContext,
  type CommandSources,
} from '../../src/renderer/lib/commands';

const context: CommandContext = {
  canBack: false,
  canForward: false,
  hasPage: true,
  bookmarked: false,
  sidebarCollapsed: false,
  inspectorOpen: true,
};

function sources(over: Partial<CommandSources> = {}): CommandSources {
  const e = new BrowserEngine(fakeClock());
  e.dispatch({ type: 'NAVIGATED', url: 'https://github.com/orbis' });
  e.dispatch({ type: 'TITLE_UPDATED', tabId: 'tab-1', title: 'ORBIS on GitHub' });
  return { state: e.getState(), bookmarks: [], visits: [], context, ...over };
}

const visit = (url: string, title: string, visitedAt = 1): HistoryEntry => ({
  id: `entry-${visitedAt}`,
  tabId: 'tab-9',
  url,
  title,
  visitedAt,
  navigationType: 'link',
});

const bookmark = (url: string, title: string): Bookmark => ({ id: 'bm-1', url, title, createdAt: 1 });

const ids = (s: CommandSources, q: string) => searchCommands(s, q).map((c) => c.id);

describe('Command Center search', () => {
  it('with no query lists open tabs first, then pages and actions', () => {
    const r = searchCommands(sources(), '');
    expect(r[0].id).toBe('tab:tab-1');
    expect(r.some((c) => c.id === 'page:history')).toBe(true);
    expect(r.some((c) => c.id === 'action:new-tab')).toBe(true);
  });

  it('finds an open tab by title and switches to it', () => {
    const r = searchCommands(sources(), 'orbis');
    const tab = r.find((c) => c.kind === 'tab')!;
    expect(tab.effect).toEqual({ type: 'switch-tab', tabId: 'tab-1' });
  });

  it('finds bookmarks and history, by title or address', () => {
    const s = sources({
      bookmarks: [bookmark('https://news.ycombinator.com/', 'Hacker News')],
      visits: [visit('https://developer.mozilla.org/en-US/', 'MDN Web Docs')],
    });
    expect(ids(s, 'hacker')).toContain('bookmark:bm-1');
    expect(ids(s, 'ycombinator')).toContain('bookmark:bm-1');
    expect(ids(s, 'mdn')).toContain('history:https://developer.mozilla.org/en-US/');
    expect(ids(s, 'mozilla')).toContain('history:https://developer.mozilla.org/en-US/');
  });

  it('needs every word of the query to match', () => {
    const s = sources({ visits: [visit('https://a.com/', 'Rust book')] });
    expect(ids(s, 'rust book')).toContain('history:https://a.com/');
    expect(ids(s, 'rust python')).not.toContain('history:https://a.com/');
  });

  it('shows an address once: an open tab or bookmark hides its history', () => {
    const s = sources({
      bookmarks: [bookmark('https://b.com/', 'Bee')],
      visits: [visit('https://github.com/orbis', 'ORBIS on GitHub'), visit('https://b.com/', 'Bee', 2)],
    });
    expect(ids(s, 'orbis').filter((id) => id.startsWith('history:'))).toEqual([]);
    expect(ids(s, 'bee').filter((id) => id.startsWith('history:'))).toEqual([]);
  });

  it('lists each address in history once', () => {
    const s = sources({
      visits: [visit('https://a.com/', 'Alpha new', 2), visit('https://a.com/', 'Alpha old', 1)],
    });
    const r = searchCommands(s, 'alpha').filter((c) => c.kind === 'history');
    expect(r.map((c) => c.title)).toEqual(['Alpha new']);
  });

  it('offers the query itself as an address or a web search', () => {
    const s = sources();
    const addr = searchCommands(s, 'example.com')[0];
    expect(addr.kind).toBe('go');
    expect(addr.effect).toEqual({ type: 'navigate', url: 'example.com' });
    const search = searchCommands(s, 'how do tides work')[0];
    expect(search.title).toBe('Search the web for “how do tides work”');
  });

  it('puts a strong match above the web search', () => {
    const r = searchCommands(sources(), 'ORBIS');
    expect(r[0].kind).toBe('tab');
    expect(r[1].kind).toBe('go');
  });

  it('ranks a match at the start of a title above one in the middle', () => {
    const s = sources({
      visits: [visit('https://x.com/', 'All about cats', 1), visit('https://y.com/', 'Cats daily', 2)],
    });
    const hist = searchCommands(s, 'cats').filter((c) => c.kind === 'history');
    expect(hist.map((c) => c.title)).toEqual(['Cats daily', 'All about cats']);
  });

  it('finds ORBIS pages and actions by name', () => {
    expect(ids(sources(), 'insights')).toContain('page:insights');
    expect(ids(sources(), 'new tab')).toContain('action:new-tab');
  });

  it('offers only actions that make sense now', () => {
    const none = { ...context, canBack: false, canForward: false, hasPage: false };
    const r = ids(sources({ context: none }), '');
    expect(r).not.toContain('action:back');
    expect(r).not.toContain('action:reload');
    expect(r).not.toContain('action:toggle-bookmark');
    const all = ids(sources({ context: { ...context, canBack: true, canForward: true } }), '');
    expect(all).toContain('action:back');
    expect(all).toContain('action:forward');
  });

  it('labels the bookmark action by the page’s current state', () => {
    const on = searchCommands(sources({ context: { ...context, bookmarked: true } }), 'bookmark');
    expect(on.find((c) => c.id === 'action:toggle-bookmark')!.title).toBe('Remove bookmark');
  });

  it('caps the list', () => {
    const visits = Array.from({ length: 200 }, (_, i) => visit(`https://s${i}.com/`, `Site ${i}`, i));
    expect(searchCommands(sources({ visits }), 'site').length).toBe(RESULT_LIMIT);
  });

  it('returns nothing but the web search for a query nothing matches', () => {
    const r = searchCommands(sources(), 'zzqqxx');
    expect(r.map((c) => c.kind)).toEqual(['go']);
  });
});

describe('Command Center with no query', () => {
  it('does not repeat an open tab as a recent page', () => {
    const s = sources({ visits: [visit('https://github.com/orbis', 'ORBIS on GitHub')] });
    const r = searchCommands(s, '');
    expect(r.filter((c) => c.subtitle === 'https://github.com/orbis')).toHaveLength(1);
  });
});

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BookmarkStore, isWebUrl } from '../../src/main/persistence/bookmarks';
import { isBookmarkId } from '../../src/shared/ipc';

let dir: string;
let file: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'orbis-bookmarks-'));
  file = join(dir, 'bookmarks.json');
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

let t = 0;
const clock = () => ++t;

describe('BookmarkStore', () => {
  it('saves a page and survives a restart', () => {
    const a = new BookmarkStore(file, clock);
    a.add('https://a.com/', 'A');
    const b = new BookmarkStore(file, clock);
    b.load();
    expect(b.list().map((x) => [x.url, x.title])).toEqual([['https://a.com/', 'A']]);
  });

  it('keeps one bookmark per address', () => {
    const s = new BookmarkStore(file, clock);
    const first = s.add('https://a.com/', 'A');
    const again = s.add('https://a.com/', 'Other name');
    expect(again).toEqual(first);
    expect(s.list()).toHaveLength(1);
  });

  it('lists newest first', () => {
    const s = new BookmarkStore(file, clock);
    s.add('https://a.com/', 'A');
    s.add('https://b.com/', 'B');
    expect(s.list().map((x) => x.title)).toEqual(['B', 'A']);
  });

  it('refuses addresses that are not web pages', () => {
    const s = new BookmarkStore(file, clock);
    for (const u of ['javascript:alert(1)', 'file:///etc/passwd', 'not a url', '']) {
      expect(s.add(u, 'x')).toBeNull();
    }
    expect(existsSync(file)).toBe(false);
  });

  it('falls back to the address for an empty name, and trims long ones', () => {
    const s = new BookmarkStore(file, clock);
    const b = s.add('https://a.com/', '   ')!;
    expect(b.title).toBe('https://a.com/');
    s.rename(b.id, 'x'.repeat(1000));
    expect(s.list()[0].title).toHaveLength(300);
  });

  it('renames and removes, refusing unknown ids', () => {
    const s = new BookmarkStore(file, clock);
    const b = s.add('https://a.com/', 'A')!;
    expect(s.rename(b.id, 'Renamed')).toBe(true);
    expect(s.list()[0].title).toBe('Renamed');
    expect(s.remove('bm-999')).toBe(false);
    expect(s.remove(b.id)).toBe(true);
    expect(s.list()).toEqual([]);
    const reloaded = new BookmarkStore(file, clock);
    reloaded.load();
    expect(reloaded.list()).toEqual([]);
  });

  it('never reuses an id after a restart', () => {
    const s = new BookmarkStore(file, clock);
    s.add('https://a.com/', 'A');
    const b = s.add('https://b.com/', 'B')!;
    s.remove(b.id);
    const next = new BookmarkStore(file, clock);
    next.load();
    expect(next.add('https://c.com/', 'C')!.id).not.toBe('bm-1');
  });

  it('stops at the cap', () => {
    const s = new BookmarkStore(file, clock, 2);
    s.add('https://a.com/', 'A');
    s.add('https://b.com/', 'B');
    expect(s.add('https://c.com/', 'C')).toBeNull();
  });

  it('sets a corrupt file aside and starts empty', () => {
    writeFileSync(file, '{not json');
    const s = new BookmarkStore(file, clock);
    s.load();
    expect(s.list()).toEqual([]);
    expect(readdirSync(dir).some((f) => f.startsWith('bookmarks.json.corrupt-'))).toBe(true);
  });

  it('drops malformed and duplicate entries but keeps the rest', () => {
    writeFileSync(
      file,
      JSON.stringify({
        version: 1,
        bookmarks: [
          { id: 'bm-1', url: 'https://a.com/', title: 'A', createdAt: 1 },
          { id: 'bm-2', url: 'https://a.com/', title: 'dup', createdAt: 2 },
          { id: 'bm-3', url: 'javascript:x', title: 'bad', createdAt: 3 },
          { id: '../x', url: 'https://b.com/', title: 'bad id', createdAt: 4 },
        ],
      }),
    );
    const s = new BookmarkStore(file, clock);
    s.load();
    expect(s.list().map((b) => b.title)).toEqual(['A']);
  });

  it('writes the file atomically, leaving no temp file', () => {
    const s = new BookmarkStore(file, clock);
    s.add('https://a.com/', 'A');
    expect(readdirSync(dir)).toEqual(['bookmarks.json']);
    expect(JSON.parse(readFileSync(file, 'utf8')).version).toBe(1);
  });
});

describe('bookmark input checks', () => {
  it('accepts only http and https', () => {
    expect(isWebUrl('https://a.com')).toBe(true);
    expect(isWebUrl('http://a.com')).toBe(true);
    expect(isWebUrl('ftp://a.com')).toBe(false);
    expect(isWebUrl(42)).toBe(false);
  });

  it('accepts only ids the store generates', () => {
    expect(isBookmarkId('bm-12')).toBe(true);
    for (const id of ['bm-', '__proto__', 'bm-1/../x', 12]) expect(isBookmarkId(id)).toBe(false);
  });
});

import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { Bookmark } from '../../shared/types';

/**
 * Bookmarks: pages the user chose to keep, across restarts.
 *
 * One bookmark per address. Bookmarking a page that is already saved changes
 * nothing, so the star in the address bar is a plain toggle. Writes are
 * immediate rather than batched: a bookmark is an explicit, rare action, and
 * losing one to a crash a second later would be noticed.
 */

export const BOOKMARKS_VERSION = 1;
/** Far above any real collection; it only stops a runaway caller filling the disk. */
export const BOOKMARKS_CAP = 5_000;
export const TITLE_MAX = 300;

export class BookmarkStore {
  private items: Bookmark[] = [];
  private nextSeq = 1;

  constructor(
    private readonly file: string,
    private readonly now: () => number = Date.now,
    private readonly cap = BOOKMARKS_CAP,
  ) {}

  /** Read the file. An unreadable one is set aside and the list starts empty. */
  load(): void {
    this.items = [];
    this.nextSeq = 1;
    if (!existsSync(this.file)) return;
    let raw: unknown;
    try {
      raw = JSON.parse(readFileSync(this.file, 'utf8'));
    } catch {
      this.quarantine();
      return;
    }
    if (!isRecord(raw) || raw.version !== BOOKMARKS_VERSION || !Array.isArray(raw.bookmarks)) {
      this.quarantine();
      return;
    }
    const seen = new Set<string>();
    // One malformed or repeated entry is dropped, not a reason to lose the rest.
    for (const b of raw.bookmarks) {
      if (!isBookmark(b) || seen.has(b.url)) continue;
      seen.add(b.url);
      this.items.push({ id: b.id, url: b.url, title: b.title, createdAt: b.createdAt });
      this.nextSeq = Math.max(this.nextSeq, seqOf(b.id) + 1);
    }
  }

  /** All bookmarks, newest first. */
  list(): Bookmark[] {
    return [...this.items].sort((a, b) => b.createdAt - a.createdAt);
  }

  has(url: string): boolean {
    return this.items.some((b) => b.url === url);
  }

  /**
   * Save a page. Returns the bookmark, or null when the address is not a web
   * page or the list is full. An address already saved returns its bookmark.
   */
  add(url: string, title: string): Bookmark | null {
    if (!isWebUrl(url)) return null;
    const existing = this.items.find((b) => b.url === url);
    if (existing) return existing;
    if (this.items.length >= this.cap) return null;
    const bookmark: Bookmark = {
      id: `bm-${this.nextSeq++}`,
      url,
      title: cleanTitle(title, url),
      createdAt: this.now(),
    };
    this.items.push(bookmark);
    this.save();
    return bookmark;
  }

  /** Rename a bookmark. An empty name falls back to the address. */
  rename(id: string, title: string): boolean {
    const b = this.items.find((x) => x.id === id);
    if (!b) return false;
    b.title = cleanTitle(title, b.url);
    this.save();
    return true;
  }

  remove(id: string): boolean {
    const before = this.items.length;
    this.items = this.items.filter((b) => b.id !== id);
    if (this.items.length === before) return false;
    this.save();
    return true;
  }

  /** Delete every bookmark. */
  clear(): void {
    this.items = [];
    this.save();
  }

  private save(): void {
    mkdirSync(dirname(this.file), { recursive: true });
    const tmp = `${this.file}.tmp`;
    const body = { version: BOOKMARKS_VERSION, savedAt: this.now(), bookmarks: this.items };
    writeFileSync(tmp, JSON.stringify(body));
    renameSync(tmp, this.file);
  }

  private quarantine(): void {
    try {
      renameSync(this.file, `${this.file}.corrupt-${this.now()}`);
    } catch {
      /* nothing to keep */
    }
  }
}

export function isWebUrl(v: unknown): v is string {
  if (typeof v !== 'string' || v.length === 0 || v.length > 2048) return false;
  try {
    const u = new URL(v);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

function cleanTitle(title: string, url: string): string {
  const t = title.replace(/\s+/g, ' ').trim().slice(0, TITLE_MAX);
  return t || url;
}

function seqOf(id: string): number {
  const n = Number(id.slice(3));
  return id.startsWith('bm-') && Number.isInteger(n) && n > 0 ? n : 0;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isBookmark(v: unknown): v is Bookmark {
  return (
    isRecord(v) &&
    typeof v.id === 'string' && /^bm-\d{1,9}$/.test(v.id) &&
    isWebUrl(v.url) &&
    typeof v.title === 'string' &&
    typeof v.createdAt === 'number' && Number.isFinite(v.createdAt)
  );
}

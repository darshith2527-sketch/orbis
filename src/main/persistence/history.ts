import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { BrowserState, HistoryEntry, NavigationType } from '../../shared/types';

/**
 * Visit history: every page ORBIS has recorded, kept after its tab closes,
 * after a later visit discards it from a tab's forward branch, and across
 * restarts.
 *
 * It is an archive, not a second history model. Tabs' paths stay the engine's
 * business; this store only copies each entry it sees, keyed by entry id, and
 * updates the copy when the engine later changes it (a title arriving, a
 * redirect rewriting the URL). Nothing here feeds back into navigation.
 */

export const HISTORY_VERSION = 1;
/** Newest visits kept. Older ones are dropped on save. */
export const HISTORY_CAP = 10_000;

const NAVIGATION_TYPES: readonly NavigationType[] = [
  'address-bar',
  'link',
  'redirect',
  'reload',
  'history',
  'same-document',
  'restore',
];

export class HistoryStore {
  private visits = new Map<string, HistoryEntry>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private dirty = false;
  /**
   * When the user last cleared history. Visits at or before this moment are
   * never archived again, even though open tabs still hold them for Back and
   * Forward — the same as clearing history in any browser leaves open tabs as
   * they are.
   */
  private cleared = 0;

  constructor(
    private readonly file: string,
    private readonly now: () => number = Date.now,
    private readonly delayMs = 1000,
    private readonly cap = HISTORY_CAP,
  ) {}

  /** Read the archive. An unreadable file is set aside and the archive starts empty. */
  load(): void {
    this.visits.clear();
    this.cleared = 0;
    if (!existsSync(this.file)) return;
    let raw: unknown;
    try {
      raw = JSON.parse(readFileSync(this.file, 'utf8'));
    } catch {
      this.quarantine();
      return;
    }
    if (!isRecord(raw) || raw.version !== HISTORY_VERSION || !Array.isArray(raw.visits)) {
      this.quarantine();
      return;
    }
    if (typeof raw.clearedBefore === 'number' && Number.isFinite(raw.clearedBefore)) {
      this.cleared = raw.clearedBefore;
    }
    // One malformed visit is dropped, not a reason to lose the rest.
    for (const v of raw.visits) if (isEntry(v)) this.visits.set(v.id, { ...v });
  }

  /**
   * Drop a visit whose page never loaded (the engine removed its entry after
   * the load was stopped). Returns whether it was known.
   */
  forget(entryId: string): boolean {
    if (!this.visits.delete(entryId)) return false;
    this.schedule();
    return true;
  }

  /** Copy any new or changed entries from the engine. Returns whether anything changed. */
  record(state: BrowserState): boolean {
    let changed = false;
    for (const tab of Object.values(state.tabs)) {
      for (const e of tab.entries) {
        if (e.visitedAt <= this.cleared || e.copyOf) continue;
        const known = this.visits.get(e.id);
        if (
          known &&
          known.url === e.url &&
          known.title === e.title &&
          known.visitedAt === e.visitedAt
        ) {
          continue;
        }
        this.visits.set(e.id, { ...e });
        changed = true;
      }
    }
    if (changed) this.schedule();
    return changed;
  }

  /** The moment history was last cleared; 0 if never. */
  get clearedBefore(): number {
    return this.cleared;
  }

  /** Forget every visit up to now, and write that to disk immediately. */
  clear(): void {
    this.visits.clear();
    this.cleared = this.now();
    this.dirty = true;
    this.flush();
  }

  /** All archived visits, newest first. */
  list(): HistoryEntry[] {
    return [...this.visits.values()].sort((a, b) => b.visitedAt - a.visitedAt);
  }

  /**
   * Highest numeric suffixes in use, so a fresh engine (first run, or a
   * session file that was set aside) can start its counters above them.
   * Otherwise a new `entry-1` would overwrite an archived `entry-1`.
   */
  maxSeqs(): { entry: number; tab: number } {
    let entry = 0;
    let tab = 0;
    for (const v of this.visits.values()) {
      entry = Math.max(entry, seqOf(v.id, 'entry-'));
      tab = Math.max(tab, seqOf(v.tabId, 'tab-'));
    }
    return { entry, tab };
  }

  flush(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    if (!this.dirty) return;
    this.dirty = false;
    const kept = this.list().slice(0, this.cap);
    if (kept.length < this.visits.size) {
      this.visits = new Map(kept.map((v) => [v.id, v]));
    }
    mkdirSync(dirname(this.file), { recursive: true });
    const tmp = `${this.file}.tmp`;
    const body = {
      version: HISTORY_VERSION,
      savedAt: this.now(),
      clearedBefore: this.cleared,
      visits: kept,
    };
    writeFileSync(tmp, JSON.stringify(body));
    renameSync(tmp, this.file);
  }

  private schedule(): void {
    this.dirty = true;
    if (this.timer) return;
    this.timer = setTimeout(() => this.flush(), this.delayMs);
  }

  private quarantine(): void {
    try {
      renameSync(this.file, `${this.file}.corrupt-${this.now()}`);
    } catch {
      /* nothing to keep */
    }
  }
}

/** Raise a state's id counters above every id the archive already holds. */
export function seedCounters(
  state: BrowserState,
  used: { entry: number; tab: number },
): BrowserState {
  return {
    ...state,
    nextEntrySeq: Math.max(state.nextEntrySeq, used.entry + 1),
    nextTabSeq: Math.max(state.nextTabSeq, used.tab + 1),
  };
}

function seqOf(id: string, prefix: string): number {
  if (!id.startsWith(prefix)) return 0;
  const n = Number(id.slice(prefix.length));
  return Number.isInteger(n) && n > 0 ? n : 0;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isEntry(v: unknown): v is HistoryEntry {
  return (
    isRecord(v) &&
    typeof v.id === 'string' &&
    v.id.length > 0 &&
    typeof v.tabId === 'string' &&
    typeof v.url === 'string' &&
    v.url.length > 0 &&
    typeof v.title === 'string' &&
    typeof v.visitedAt === 'number' &&
    Number.isFinite(v.visitedAt) &&
    NAVIGATION_TYPES.includes(v.navigationType as NavigationType) &&
    (v.fromEntryId === undefined || typeof v.fromEntryId === 'string')
  );
}

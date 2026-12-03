import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { BrowserState } from '../../shared/types';
import type { SnapshotKind, SnapshotSummary } from '../../shared/ipc';
import { fromSnapshot, toSnapshot, type SessionSnapshot } from './session';

/**
 * Session Time Machine: saved browsing states to go back to.
 *
 * Distinct from history. History records each navigation; a snapshot records
 * a whole moment — which workspaces, tabs and groups were open, and each tab's
 * path and position — so it can be put back. Snapshots are taken every few
 * minutes while something changes, when ORBIS closes, when the user asks, and
 * before a restore replaces the session, so a restore can itself be undone.
 *
 * Stored in one JSON file, written atomically like the session file. Each
 * snapshot is the same format as the session file and is checked the same way
 * before it is restored; one that fails is reported, never half-restored.
 */

export const SNAPSHOTS_VERSION = 1;
/** Most snapshots kept. The oldest automatic ones go first; saved ones are kept longest. */
export const SNAPSHOT_CAP = 60;

interface StoredSnapshot {
  id: string;
  takenAt: number;
  kind: SnapshotKind;
  /** What was open, for telling snapshots apart: each tab's current address. */
  fingerprint: string;
  session: SessionSnapshot;
}

export class SnapshotStore {
  private items: StoredSnapshot[] = [];
  private seq = 1;

  constructor(
    private readonly file: string,
    private readonly now: () => number = Date.now,
    private readonly cap = SNAPSHOT_CAP,
  ) {}

  load(): void {
    this.items = [];
    if (!existsSync(this.file)) return;
    try {
      const raw = JSON.parse(readFileSync(this.file, 'utf8')) as unknown;
      if (!isRecord(raw) || raw.version !== SNAPSHOTS_VERSION || !Array.isArray(raw.snapshots)) {
        throw new Error('unrecognised');
      }
      for (const s of raw.snapshots) {
        if (
          isRecord(s) &&
          typeof s.id === 'string' &&
          typeof s.takenAt === 'number' &&
          typeof s.kind === 'string' &&
          typeof s.fingerprint === 'string' &&
          isRecord(s.session)
        ) {
          this.items.push(s as unknown as StoredSnapshot);
        }
      }
      this.seq = 1 + Math.max(0, ...this.items.map((s) => Number(s.id.slice(5)) || 0));
    } catch {
      try {
        renameSync(this.file, `${this.file}.corrupt-${this.now()}`);
      } catch {
        /* nothing to keep */
      }
    }
  }

  /**
   * Save the state as a snapshot. An automatic one is skipped when nothing
   * open has changed since the newest snapshot. Returns the new id, or null.
   */
  take(state: BrowserState, kind: SnapshotKind): string | null {
    const fingerprint = fingerprintOf(state);
    const newest = this.items[0];
    if (kind === 'auto' || kind === 'on-quit') {
      if (newest && newest.fingerprint === fingerprint) return null;
    }
    // A session with nothing loaded in it is not worth going back to.
    if (!Object.values(state.tabs).some((t) => t.entries.length > 0)) return null;
    const id = `snap-${this.seq++}`;
    this.items.unshift({
      id,
      takenAt: this.now(),
      kind,
      fingerprint,
      session: toSnapshot(state, this.now()),
    });
    this.trim();
    this.write();
    return id;
  }

  list(): SnapshotSummary[] {
    return this.items.map(summarise);
  }

  /** The snapshot as an engine state, or null if missing or no longer valid. */
  state(id: string): BrowserState | null {
    const item = this.items.find((s) => s.id === id);
    if (!item) return null;
    return fromSnapshot(structuredClone(item.session));
  }

  remove(id: string): boolean {
    const before = this.items.length;
    this.items = this.items.filter((s) => s.id !== id);
    if (this.items.length === before) return false;
    this.write();
    return true;
  }

  clear(): void {
    this.items = [];
    this.write();
  }

  /** Over the cap, the oldest automatic snapshots go first, then the oldest of any kind. */
  private trim(): void {
    while (this.items.length > this.cap) {
      let at = -1;
      for (let i = this.items.length - 1; i >= 0; i--) {
        if (this.items[i].kind !== 'manual') {
          at = i;
          break;
        }
      }
      this.items.splice(at >= 0 ? at : this.items.length - 1, 1);
    }
  }

  private write(): void {
    mkdirSync(dirname(this.file), { recursive: true });
    const tmp = `${this.file}.tmp`;
    writeFileSync(tmp, JSON.stringify({ version: SNAPSHOTS_VERSION, snapshots: this.items }));
    renameSync(tmp, this.file);
  }
}

function fingerprintOf(state: BrowserState): string {
  return state.workspaceOrder
    .map((ws) =>
      state.tabOrder
        .filter((id) => state.tabs[id]?.workspaceId === ws)
        .map((id) => {
          const t = state.tabs[id];
          return t.currentIndex >= 0 ? t.entries[t.currentIndex].url : '';
        })
        .join('\n'),
    )
    .join('\n--\n');
}

/** What the Time Machine page shows: names, titles and addresses, no history paths. */
function summarise(s: StoredSnapshot): SnapshotSummary {
  const session = s.session;
  const workspaces = (session.workspaceOrder ?? []).map((wsId) => {
    const ws = session.workspaces?.[wsId];
    const tabs = (session.tabOrder ?? [])
      .map((id) => session.tabs?.[id])
      .filter((t) => t && t.workspaceId === wsId)
      .map((t) => {
        const e = t!.currentIndex >= 0 ? t!.entries[t!.currentIndex] : undefined;
        return { title: e?.title || t!.title || 'New Tab', url: e?.url ?? '' };
      });
    return { name: ws?.name ?? 'Workspace', color: ws?.color ?? 'violet', tabs };
  });
  return {
    id: s.id,
    takenAt: s.takenAt,
    kind: s.kind,
    workspaces,
    tabCount: workspaces.reduce((n, w) => n + w.tabs.length, 0),
    groupCount: Object.keys(session.groups ?? {}).length,
  };
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

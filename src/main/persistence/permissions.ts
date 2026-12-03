import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { PermissionDecision, PermissionKind, SitePermissions } from '../../shared/types';

/**
 * What the user decided, per website, for the powerful features a site has to
 * ask for: camera, microphone, location and notifications.
 *
 * Keyed by origin (scheme + host + port), as browsers do, so allowing the
 * camera on https://meet.example.com says nothing about http://example.com.
 * A site with no decision for a feature is asked the next time it wants it.
 */

export const PERMISSIONS_VERSION = 1;
export const PERMISSION_KINDS: readonly PermissionKind[] = [
  'camera',
  'microphone',
  'location',
  'notifications',
];
/** Far above any real number of sites; stops a runaway caller filling the disk. */
const SITE_CAP = 2_000;

export class PermissionStore {
  private sites = new Map<string, Partial<Record<PermissionKind, PermissionDecision>>>();

  constructor(
    private readonly file: string,
    private readonly now: () => number = Date.now,
  ) {}

  /** Read the file. An unreadable one is set aside and every site is asked again. */
  load(): void {
    this.sites.clear();
    if (!existsSync(this.file)) return;
    let raw: unknown;
    try {
      raw = JSON.parse(readFileSync(this.file, 'utf8'));
    } catch {
      this.quarantine();
      return;
    }
    if (!isRecord(raw) || raw.version !== PERMISSIONS_VERSION || !isRecord(raw.sites)) {
      this.quarantine();
      return;
    }
    for (const [origin, decisions] of Object.entries(raw.sites)) {
      if (!isWebOrigin(origin) || !isRecord(decisions)) continue;
      const kept: Partial<Record<PermissionKind, PermissionDecision>> = {};
      for (const kind of PERMISSION_KINDS) {
        const d = decisions[kind];
        if (d === 'allow' || d === 'block') kept[kind] = d;
      }
      if (Object.keys(kept).length > 0) this.sites.set(origin, kept);
    }
  }

  get(origin: string, kind: PermissionKind): PermissionDecision | null {
    return this.sites.get(origin)?.[kind] ?? null;
  }

  /** Remember a decision. Returns false for an origin that is not a web page. */
  set(origin: string, kinds: readonly PermissionKind[], decision: PermissionDecision): boolean {
    if (!isWebOrigin(origin) || kinds.length === 0) return false;
    const existing = this.sites.get(origin);
    if (!existing && this.sites.size >= SITE_CAP) return false;
    const next = { ...existing };
    for (const kind of kinds) next[kind] = decision;
    this.sites.set(origin, next);
    this.save();
    return true;
  }

  /** Forget every decision for one site, so it is asked again. */
  reset(origin: string): boolean {
    if (!this.sites.delete(origin)) return false;
    this.save();
    return true;
  }

  /** Forget every decision for every site. */
  clear(): void {
    this.sites.clear();
    this.save();
  }

  /** Every site with at least one decision, alphabetical. */
  list(): SitePermissions[] {
    return [...this.sites.entries()]
      .map(([origin, decisions]) => ({ origin, decisions: { ...decisions } }))
      .sort((a, b) => a.origin.localeCompare(b.origin));
  }

  private save(): void {
    mkdirSync(dirname(this.file), { recursive: true });
    const tmp = `${this.file}.tmp`;
    const body = {
      version: PERMISSIONS_VERSION,
      savedAt: this.now(),
      sites: Object.fromEntries(this.sites),
    };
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

/** An http(s) origin exactly as `new URL(...).origin` writes it. */
export function isWebOrigin(v: unknown): v is string {
  if (typeof v !== 'string' || v.length === 0 || v.length > 512) return false;
  try {
    const u = new URL(v);
    return (u.protocol === 'http:' || u.protocol === 'https:') && u.origin === v;
  } catch {
    return false;
  }
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

import type { Session, WebContents } from 'electron';
import type { PermissionKind, PermissionPrompt } from '../../shared/types';
import { isWebOrigin, type PermissionStore } from '../persistence/permissions';

/**
 * Website permissions: what a page may use without asking, what it must ask
 * the user for, and what it never gets.
 *
 * Chromium asks the session before a page may use a powerful feature. Without
 * a handler Electron grants everything, so any site could open the camera,
 * read the location or send notifications silently. Here every request is
 * classified:
 *
 * - harmless features a page needs to work (fullscreen video, copying to the
 *   clipboard, games locking the pointer, protected video) are allowed;
 * - camera, microphone, location and notifications are asked for, once per
 *   site, and the answer remembered;
 * - everything else (USB, serial, MIDI, reading the clipboard, screen
 *   capture, ...) is refused until ORBIS has a way to ask for it properly.
 */

/** Features a page may use without asking. */
const ALWAYS_ALLOWED = new Set(['fullscreen', 'clipboard-sanitized-write', 'pointerLock', 'mediaKeySystem']);

export type Classification = 'allow' | 'deny' | PermissionKind[];

/**
 * What a request is. `mediaTypes` is Chromium's list for a request
 * ('video', 'audio'); a check passes a single `mediaType` instead.
 */
export function classify(permission: string, mediaTypes: readonly string[] = []): Classification {
  if (ALWAYS_ALLOWED.has(permission)) return 'allow';
  switch (permission) {
    case 'media': {
      const kinds: PermissionKind[] = [];
      if (mediaTypes.includes('video')) kinds.push('camera');
      if (mediaTypes.includes('audio')) kinds.push('microphone');
      return kinds.length > 0 ? kinds : 'deny';
    }
    case 'geolocation':
      return ['location'];
    case 'notifications':
      return ['notifications'];
    default:
      return 'deny';
  }
}

/** The origin of a URL, or null when it is not an http(s) page. */
export function originOf(url: string | undefined): string | null {
  if (!url) return null;
  try {
    const origin = new URL(url).origin;
    return isWebOrigin(origin) ? origin : null;
  } catch {
    return null;
  }
}

interface Pending {
  prompt: PermissionPrompt;
  callbacks: ((granted: boolean) => void)[];
}

export class PermissionGate {
  private pending = new Map<number, Pending>();
  private nextId = 1;

  constructor(
    private readonly store: PermissionStore,
    /** Which ORBIS tab a page belongs to; null for anything that is not a tab. */
    private readonly tabIdFor: (wc: WebContents) => string | null,
    /** The list of waiting prompts changed. */
    private readonly onChange: () => void,
  ) {}

  attach(ses: Session): void {
    ses.setPermissionRequestHandler((wc, permission, callback, details) => {
      const mediaTypes = 'mediaTypes' in details ? (details.mediaTypes ?? []) : [];
      this.request(wc, permission, mediaTypes, details.requestingUrl, callback);
    });
    ses.setPermissionCheckHandler((_wc, permission, requestingOrigin, details) => {
      const mediaType = 'mediaType' in details ? details.mediaType : undefined;
      return this.check(permission, mediaType ? [mediaType] : [], requestingOrigin);
    });
  }

  /** Answer a page's request: now, from a remembered decision, or by asking. */
  request(
    wc: WebContents,
    permission: string,
    mediaTypes: readonly string[],
    requestingUrl: string | undefined,
    callback: (granted: boolean) => void,
  ): void {
    const c = classify(permission, mediaTypes);
    if (c === 'allow' || c === 'deny') return callback(c === 'allow');

    const origin = originOf(requestingUrl);
    const tabId = this.tabIdFor(wc);
    if (!origin || !tabId) return callback(false);

    const decided = c.map((k) => this.store.get(origin, k));
    if (decided.includes('block')) return callback(false);
    const undecided = c.filter((_, i) => decided[i] === null);
    if (undecided.length === 0) return callback(true);

    // A page asking again while its question is still on screen shares it.
    for (const p of this.pending.values()) {
      const same =
        p.prompt.tabId === tabId &&
        p.prompt.origin === origin &&
        p.prompt.kinds.length === undecided.length &&
        undecided.every((k) => p.prompt.kinds.includes(k));
      if (same) {
        p.callbacks.push(callback);
        return;
      }
    }

    const id = this.nextId++;
    this.pending.set(id, { prompt: { id, tabId, origin, kinds: undecided }, callbacks: [callback] });
    this.onChange();
  }

  /** Whether a page may use a feature right now, without asking. */
  check(permission: string, mediaTypes: readonly string[], requestingOrigin: string): boolean {
    const c = classify(permission, mediaTypes);
    if (c === 'allow' || c === 'deny') return c === 'allow';
    const origin = originOf(requestingOrigin);
    if (!origin) return false;
    return c.every((k) => this.store.get(origin, k) === 'allow');
  }

  /** The user answered a prompt. The answer is remembered for the site. */
  decide(id: number, allow: boolean): boolean {
    const p = this.pending.get(id);
    if (!p) return false;
    this.pending.delete(id);
    this.store.set(p.prompt.origin, p.prompt.kinds, allow ? 'allow' : 'block');
    for (const cb of p.callbacks) cb(allow);
    this.onChange();
    return true;
  }

  /**
   * A tab navigated away or closed: its questions no longer apply, and the
   * page that asked is gone. Refused, not remembered, so the site asks again.
   */
  dropTab(tabId: string): void {
    let changed = false;
    for (const [id, p] of this.pending) {
      if (p.prompt.tabId !== tabId) continue;
      this.pending.delete(id);
      for (const cb of p.callbacks) cb(false);
      changed = true;
    }
    if (changed) this.onChange();
  }

  /** Prompts waiting for an answer, oldest first. */
  list(): PermissionPrompt[] {
    return [...this.pending.values()].map((p) => ({ ...p.prompt, kinds: [...p.prompt.kinds] }));
  }
}

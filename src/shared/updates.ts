/**
 * Automatic updates: the vocabulary shared by the main process and the
 * interface, and the pure rules behind them (so they are unit-tested without
 * Electron).
 *
 * ORBIS never checks for updates until the user has said yes, once, on first
 * launch. A check asks GitHub for the newest release's manifest and nothing
 * else: no identifier, no usage data. See PRIVACY.md.
 */

/** Where releases are published: a public repository that holds only installers. */
export const RELEASES_OWNER = 'darshith2527-sketch';
export const RELEASES_REPO = 'orbis-releases';

/** How often an automatic check runs while ORBIS stays open. */
export const CHECK_EVERY_MS = 6 * 60 * 60_000;

/**
 * `stable` gets releases such as 1.4.0. `beta` also gets pre-releases such as
 * 1.5.0-beta.2, and the stable releases that follow them.
 */
export type UpdateChannel = 'stable' | 'beta';

export interface UpdatePrefs {
  /** null: not asked yet. Nothing is checked until this is true. */
  autoCheck: boolean | null;
  channel: UpdateChannel;
  /** When the last check finished (ms since epoch), or null. */
  lastCheck: number | null;
}

/**
 * Where an update stands.
 *  - `disabled`: a development build; updates come from git, not releases.
 *  - `idle`: nothing checked since ORBIS started.
 *  - `checking`, `none` (up to date), `available`, `downloading`,
 *  - `ready`: downloaded and verified; installs on restart.
 *  - `error`: the last step failed; `error` says what. Nothing was changed.
 */
export type UpdatePhase =
  'disabled' | 'idle' | 'checking' | 'none' | 'available' | 'downloading' | 'ready' | 'error';

export interface AvailableUpdate {
  version: string;
  /** Release notes as plain text, or '' if the release has none. */
  notes: string;
  /** ISO date the release was published, if known. */
  date: string | null;
  /** The release's page, where the installers can also be downloaded by hand. */
  pageUrl: string;
}

export interface UpdateStatus {
  /** The version running now. */
  version: string;
  prefs: UpdatePrefs;
  phase: UpdatePhase;
  available: AvailableUpdate | null;
  /** 0–100 while downloading. */
  percent: number | null;
  /** What went wrong, in words for the user. */
  error: string | null;
  /**
   * Whether ORBIS can replace itself. False on a Mac build without a Developer
   * ID signature (Apple's updater refuses those) and on Linux outside an
   * AppImage; there, "Get it" opens the release page instead.
   */
  canInstallInPlace: boolean;
}

export type UpdateAction = 'check' | 'download' | 'install' | 'open-page';

export const DEFAULT_PREFS: UpdatePrefs = { autoCheck: null, channel: 'stable', lastCheck: null };

/** A version with a pre-release part (1.2.0-beta.1) is a beta. */
export function isPrerelease(version: string): boolean {
  return /^\d+\.\d+\.\d+-/.test(version);
}

/** Read stored prefs, keeping only well-formed values. A beta build defaults to the beta channel. */
export function parsePrefs(raw: unknown, currentVersion: string): UpdatePrefs {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const channel: UpdateChannel =
    o.channel === 'beta' || o.channel === 'stable'
      ? o.channel
      : isPrerelease(currentVersion)
        ? 'beta'
        : 'stable';
  return {
    autoCheck: typeof o.autoCheck === 'boolean' ? o.autoCheck : null,
    channel,
    lastCheck:
      typeof o.lastCheck === 'number' && Number.isFinite(o.lastCheck) && o.lastCheck > 0
        ? o.lastCheck
        : null,
  };
}

/** A change the interface may ask for. Anything else is ignored. */
export function applyPrefsChange(prefs: UpdatePrefs, change: unknown): UpdatePrefs {
  const c = (change && typeof change === 'object' ? change : {}) as Record<string, unknown>;
  return {
    ...prefs,
    autoCheck: typeof c.autoCheck === 'boolean' ? c.autoCheck : prefs.autoCheck,
    channel: c.channel === 'beta' || c.channel === 'stable' ? c.channel : prefs.channel,
  };
}

/** Whether an automatic check is due: only with consent, and not more often than CHECK_EVERY_MS. */
export function shouldAutoCheck(prefs: UpdatePrefs, now: number): boolean {
  if (prefs.autoCheck !== true) return false;
  if (prefs.lastCheck === null || prefs.lastCheck > now) return true;
  return now - prefs.lastCheck >= CHECK_EVERY_MS;
}

/** The public page of a release. */
export function releasePageUrl(version: string): string {
  return `https://github.com/${RELEASES_OWNER}/${RELEASES_REPO}/releases/tag/v${encodeURIComponent(version)}`;
}

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  '#39': "'",
};

/**
 * Release notes as plain text. GitHub sends them as HTML, and several
 * releases' notes may come as a list; the interface shows text only, so
 * nothing in a release body can run or load anything.
 */
export function plainReleaseNotes(
  notes: string | ReadonlyArray<{ version: string; note: string | null }> | null | undefined,
): string {
  if (!notes) return '';
  if (Array.isArray(notes)) {
    return notes
      .map((n) => {
        const body = plainReleaseNotes(n.note);
        return body ? `${n.version}\n${body}` : n.version;
      })
      .join('\n\n');
  }
  return (
    (notes as string)
      .replace(/<\s*(script|style)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, '')
      .replace(/<\s*li[^>]*>/gi, '\n• ')
      .replace(/<\s*(br|\/p|\/h\d|\/li|\/ul|\/ol|\/div)[^>]*>/gi, '\n')
      .replace(/<[^>]*>/g, '')
      .replace(/&(#?\w+);/g, (m, e: string) => ENTITIES[e] ?? m)
      // Notes from a manifest are Markdown rather than HTML: drop its markers.
      .replace(/^#{1,6}\s+/gm, '')
      .replace(/^[-*]\s+/gm, '• ')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
  );
}

/** Turn an updater error into something the user can act on. Never shows a stack. */
export function describeUpdateError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  if (/sha512 checksum mismatch|checksum/i.test(msg)) {
    return 'The download did not match the published checksum, so it was thrown away. Nothing was installed.';
  }
  if (/code signature|signature|not signed|designated requirement/i.test(msg)) {
    return 'The update was not signed the same way as this copy of ORBIS, so it was not installed.';
  }
  if (/ENOTFOUND|ECONNREFUSED|ETIMEDOUT|EAI_AGAIN|ERR_INTERNET|net::|offline|socket/i.test(msg)) {
    return 'Could not reach GitHub. Check your connection and try again.';
  }
  if (/404|Cannot find latest|No published versions|Unable to find latest version/i.test(msg)) {
    return 'No published release was found for this channel yet.';
  }
  if (/ENOSPC/i.test(msg)) return 'There is not enough disk space to download the update.';
  return 'The update could not be completed. Nothing was changed; you can try again or download it from the release page.';
}

/**
 * The test hook's feed address, if it is safe: plain http to this computer only
 * (127.0.0.1, localhost or ::1), so ORBIS_UPDATE_FEED can never point updates at
 * another machine.
 */
export function loopbackFeed(raw: string | undefined): string | null {
  if (!raw) return null;
  try {
    const u = new URL(raw);
    const host = u.hostname.replace(/^\[|\]$/g, '');
    const local = ['127.0.0.1', 'localhost', '::1'].includes(host);
    if (u.protocol === 'http:' && local && !u.username && !u.password) return u.href;
  } catch {
    /* ignored */
  }
  console.warn('[orbis] ORBIS_UPDATE_FEED ignored: only http://127.0.0.1 or localhost is accepted');
  return null;
}

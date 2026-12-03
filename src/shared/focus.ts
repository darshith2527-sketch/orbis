/**
 * Focus Mode's site list: which pages stay closed while a focus session runs.
 *
 * Shared by the main process, which refuses navigations to these sites, and
 * the interface, which covers a tab already on one. A site matches itself and
 * its subdomains: "youtube.com" covers m.youtube.com, not notyoutube.com.
 */

/** Suggested when the user first turns blocking on; edited freely afterwards. */
export const SUGGESTED_FOCUS_BLOCKS = [
  'youtube.com',
  'x.com',
  'twitter.com',
  'reddit.com',
  'instagram.com',
  'facebook.com',
  'tiktok.com',
  'netflix.com',
] as const;

/** Most sites on the list. */
export const MAX_FOCUS_BLOCKS = 200;

/**
 * A site as the user typed it ("https://www.YouTube.com/watch", "reddit.com")
 * reduced to a host ("youtube.com"), or null if it isn't one.
 */
export function normaliseSite(raw: string): string | null {
  const text = raw.trim().toLowerCase();
  if (!text) return null;
  let host: string;
  try {
    host = new URL(/^[a-z][a-z0-9+.-]*:\/\//.test(text) ? text : `https://${text}`).hostname;
  } catch {
    return null;
  }
  host = host.replace(/^www\./, '').replace(/\.$/, '');
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host) && host !== 'localhost') return null;
  return host;
}

/** Parse a list typed one site per line (or separated by commas): cleaned, de-duplicated. */
export function parseSiteList(text: string): string[] {
  const out: string[] = [];
  for (const part of text.split(/[\n,]+/)) {
    const site = normaliseSite(part);
    if (site && !out.includes(site)) out.push(site);
  }
  return out.slice(0, MAX_FOCUS_BLOCKS);
}

/** Whether a page's address is on one of the blocked sites. */
export function isBlockedUrl(url: string, sites: readonly string[]): boolean {
  if (sites.length === 0) return false;
  let host: string;
  try {
    const u = new URL(url);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
    host = u.hostname.toLowerCase().replace(/\.$/, '');
  } catch {
    return false;
  }
  return sites.some((s) => host === s || host.endsWith(`.${s}`));
}

export function isSiteList(v: unknown): v is string[] {
  return (
    Array.isArray(v) &&
    v.length <= MAX_FOCUS_BLOCKS &&
    v.every((s) => typeof s === 'string' && normaliseSite(s) === s)
  );
}

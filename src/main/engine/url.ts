/**
 * URL normalisation and validation.
 *
 * Policy: trim, reject opaque and dangerous schemes outright, treat a bare host
 * as https, accept only http(s), reject embedded credentials, and require a
 * hostname that is either dotted, an IP, or localhost. Anything else is refused
 * rather than silently stored, so no entry in any history is ever a blank or a
 * garbage string (invariant I6).
 */

/** A scheme only counts as a scheme when it is followed by "//". */
const SCHEME_RE = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//;

/**
 * Schemes refused before parsing. Several of these would otherwise survive the
 * "prepend https://" path and parse into something surprising, and `javascript:`
 * in particular must never reach a browser's address bar.
 */
const OPAQUE_SCHEME_RE = /^(javascript|data|file|about|blob|mailto|ftp|ws|wss|chrome|view-source):/i;

const IPV4_RE = /^\d{1,3}(\.\d{1,3}){3}$/;

export interface NormalisedUrl {
  ok: boolean;
  url?: string;
  /** A short display title derived from the host, since we do not fetch titles. */
  title?: string;
}

export function normaliseUrl(raw: string): NormalisedUrl {
  if (typeof raw !== 'string') return { ok: false };
  const trimmed = raw.trim();
  if (trimmed.length === 0) return { ok: false };

  // Internal whitespace is never valid in a URL the user typed, and would
  // otherwise be percent-encoded into nonsense.
  if (/\s/.test(trimmed)) return { ok: false };
  if (OPAQUE_SCHEME_RE.test(trimmed)) return { ok: false };

  const withScheme = SCHEME_RE.test(trimmed) ? trimmed : `https://${trimmed}`;

  let parsed: URL;
  try {
    parsed = new URL(withScheme);
  } catch {
    return { ok: false };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return { ok: false };
  if (!parsed.hostname) return { ok: false };
  // Embedded credentials are a phishing shape, not something to store.
  if (parsed.username || parsed.password) return { ok: false };

  const host = parsed.hostname;
  const isLocal = host === 'localhost' || IPV4_RE.test(host) || host.startsWith('[');
  if (!isLocal && !host.includes('.')) return { ok: false };
  if (host.startsWith('.') || host.endsWith('.')) return { ok: false };

  return { ok: true, url: parsed.toString(), title: titleFromUrl(parsed) };
}

export function titleFromUrl(url: URL | string): string {
  const u = typeof url === 'string' ? safeParse(url) : url;
  if (!u) return 'Untitled';
  return u.hostname.replace(/^www\./, '') || 'Untitled';
}

function safeParse(s: string): URL | null {
  try {
    return new URL(s);
  } catch {
    return null;
  }
}

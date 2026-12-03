/**
 * Omnibox resolution: deciding whether what someone typed is an address or a
 * search.
 *
 * This runs *before* the engine's URL validation. The engine stays strict —
 * only well-formed http(s) URLs ever enter a tab's history — and this layer is
 * what makes the address bar behave like a browser's rather than a URL field:
 * `youtube.com` navigates, `youtube` searches, `best ramen tokyo` searches.
 *
 * Pure and shared, so it is unit-tested and so the renderer could preview the
 * decision without duplicating the rules.
 */

export type OmniboxKind = 'url' | 'search';

export interface OmniboxResult {
  kind: OmniboxKind;
  /** The URL to actually load. For a search, the provider's query URL. */
  url: string;
  /** What the user typed, trimmed. */
  input: string;
}

/** Where searches go. One constant, so changing provider is a one-line edit. */
export const SEARCH_PROVIDER = {
  name: 'Google',
  queryUrl: (q: string) => `https://www.google.com/search?q=${encodeURIComponent(q)}`,
};

const EXPLICIT_SCHEME = /^([a-zA-Z][a-zA-Z0-9+.-]*):\/\//;
const LOCALHOST = /^localhost(:\d{1,5})?(\/.*)?$/i;
const IPV4 = /^\d{1,3}(\.\d{1,3}){3}(:\d{1,5})?(\/.*)?$/;
/** host.tld, optionally with port and path. The TLD must be alphabetic. */
const HOSTNAME = /^[a-zA-Z0-9](?:[a-zA-Z0-9-]*[a-zA-Z0-9])?(?:\.[a-zA-Z0-9-]+)*\.[a-zA-Z]{2,24}(:\d{1,5})?(\/.*)?$/;

/**
 * Decide what the user meant.
 *
 * The rules, in the order a browser applies them:
 *  1. Anything with whitespace inside is a search. Nobody types a URL with a
 *     space in it, and everybody types searches with spaces.
 *  2. An explicit http:// or https:// scheme is an address, taken as given.
 *  3. Any other explicit scheme (javascript:, data:, file:) is neither — it is
 *     treated as a search rather than loaded, so a pasted `javascript:` payload
 *     cannot be executed by pressing Enter.
 *  4. localhost, an IPv4 address, or something shaped like host.tld is an
 *     address. https:// is assumed for a host.tld; http:// for localhost and
 *     IP addresses, which are almost always local servers without TLS, as
 *     other browsers assume.
 *  5. Everything else is a search. A bare word like `youtube` lands here.
 */
export function resolveOmniboxInput(raw: string): OmniboxResult | null {
  const input = typeof raw === 'string' ? raw.trim() : '';
  if (!input) return null;

  if (/\s/.test(input)) {
    return { kind: 'search', url: SEARCH_PROVIDER.queryUrl(input), input };
  }

  const scheme = EXPLICIT_SCHEME.exec(input);
  if (scheme) {
    const protocol = scheme[1].toLowerCase();
    if (protocol === 'http' || protocol === 'https') {
      return { kind: 'url', url: input, input };
    }
    // A scheme we will not load. Searching for it is safe and more useful than
    // a silent refusal.
    return { kind: 'search', url: SEARCH_PROVIDER.queryUrl(input), input };
  }

  // A bare "mailto:someone@example.com" style input has a scheme but no "//".
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(input) && !LOCALHOST.test(input) && !IPV4.test(input)) {
    return { kind: 'search', url: SEARCH_PROVIDER.queryUrl(input), input };
  }

  if (LOCALHOST.test(input) || IPV4.test(input)) {
    return { kind: 'url', url: `http://${input}`, input };
  }
  if (HOSTNAME.test(input)) {
    return { kind: 'url', url: `https://${input}`, input };
  }

  return { kind: 'search', url: SEARCH_PROVIDER.queryUrl(input), input };
}

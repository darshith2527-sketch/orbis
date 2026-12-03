import { describe, expect, it } from 'vitest';
import { resolveOmniboxInput, SEARCH_PROVIDER } from '../../src/shared/omnibox';
import { normaliseUrl } from '../../src/main/engine/url';

const kind = (s: string) => resolveOmniboxInput(s)?.kind;
const url = (s: string) => resolveOmniboxInput(s)?.url;

describe('addresses', () => {
  it.each([
    'youtube.com',
    'www.youtube.com',
    'example.co.uk',
    'sub.domain.example.org/path?q=1',
    'localhost:5173',
    '127.0.0.1:8080',
    'https://github.com',
    'http://example.com',
  ])('treats %j as an address', (input) => {
    expect(kind(input)).toBe('url');
  });

  it('assumes https for a bare host', () => {
    expect(url('youtube.com')).toBe('https://youtube.com');
  });

  it('leaves an explicit scheme alone', () => {
    expect(url('http://example.com')).toBe('http://example.com');
  });
});

describe('searches', () => {
  it.each([
    'youtube',
    'best ramen tokyo',
    'how do browsers work',
    'react',
    'what is 2 + 2',
  ])('treats %j as a search', (input) => {
    expect(kind(input)).toBe('search');
  });

  it('builds a provider query url with the input encoded', () => {
    const r = resolveOmniboxInput('best ramen tokyo')!;
    expect(r.url).toBe(SEARCH_PROVIDER.queryUrl('best ramen tokyo'));
    expect(r.url).toContain('best%20ramen%20tokyo');
  });

  it('searches rather than loads a scheme we refuse to execute', () => {
    // Pressing Enter on a pasted javascript: payload must never run it.
    expect(kind('javascript:alert(1)')).toBe('search');
    expect(kind('data:text/html,<h1>x')).toBe('search');
    expect(kind('file:///etc/passwd')).toBe('search');
    expect(kind('mailto:someone@example.com')).toBe('search');
  });
});

describe('edges', () => {
  it('returns null for empty input', () => {
    expect(resolveOmniboxInput('')).toBeNull();
    expect(resolveOmniboxInput('   ')).toBeNull();
  });

  it('trims before deciding', () => {
    expect(kind('  youtube.com  ')).toBe('url');
  });

  it('treats a trailing-dot host as a search, not a malformed address', () => {
    expect(kind('youtube.')).toBe('search');
  });
});

describe('whatever it resolves to, the engine will accept', () => {
  it.each(['youtube', 'youtube.com', 'best ramen tokyo', 'localhost:5173', 'javascript:alert(1)'])(
    'produces an engine-valid url for %j',
    (input) => {
      const r = resolveOmniboxInput(input)!;
      // The engine stays strict; this layer must never hand it something it
      // would refuse, or Enter would appear to do nothing.
      expect(normaliseUrl(r.url).ok).toBe(true);
    },
  );
});

describe('scheme assumed for a typed address', () => {
  it('uses http for localhost and IP addresses, which are local servers', () => {
    expect(resolveOmniboxInput('localhost:5173')?.url).toBe('http://localhost:5173');
    expect(resolveOmniboxInput('127.0.0.1:8080/x')?.url).toBe('http://127.0.0.1:8080/x');
  });

  it('uses https for everything else', () => {
    expect(resolveOmniboxInput('example.com')?.url).toBe('https://example.com');
  });

  it('keeps a scheme the user typed', () => {
    expect(resolveOmniboxInput('https://localhost:8443')?.url).toBe('https://localhost:8443');
  });
});

import { describe, expect, it } from 'vitest';
import { normaliseUrl, titleFromUrl } from '../../src/main/engine/url';

describe('normaliseUrl', () => {
  it('accepts a bare host and adds https', () => {
    const r = normaliseUrl('example.com');
    expect(r.ok).toBe(true);
    expect(r.url).toBe('https://example.com/');
  });

  it('keeps an explicit scheme', () => {
    expect(normaliseUrl('http://example.com').url).toBe('http://example.com/');
  });

  it('trims surrounding whitespace', () => {
    expect(normaliseUrl('  example.com  ').ok).toBe(true);
  });

  it.each(['', '   ', 'hello world', 'htp:/x', 'javascript:alert(1)', 'file:///etc/passwd', 'notahost'])(
    'refuses %j',
    (input) => {
      expect(normaliseUrl(input).ok).toBe(false);
    },
  );

  it('accepts localhost and bare IPs', () => {
    expect(normaliseUrl('localhost:3000').ok).toBe(true);
    expect(normaliseUrl('127.0.0.1:8080').ok).toBe(true);
  });

  it('refuses hostnames with leading or trailing dots', () => {
    expect(normaliseUrl('.example.com').ok).toBe(false);
    expect(normaliseUrl('example.com.').ok).toBe(false);
  });

  it('refuses embedded credentials — a phishing shape, not a page', () => {
    expect(normaliseUrl('https://user:pass@example.com').ok).toBe(false);
    expect(normaliseUrl('mailto:someone@example.com').ok).toBe(false);
  });

  it('refuses opaque and dangerous schemes', () => {
    for (const u of ['data:text/html,<h1>x', 'about:blank', 'view-source:https://a.com', 'ws://a.com']) {
      expect(normaliseUrl(u).ok).toBe(false);
    }
  });

  it('derives a title from the host, dropping www', () => {
    expect(titleFromUrl('https://www.example.com/a/b')).toBe('example.com');
  });
});

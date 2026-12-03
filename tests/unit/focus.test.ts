import { describe, expect, it } from 'vitest';
import { isBlockedUrl, isSiteList, normaliseSite, parseSiteList } from '../../src/shared/focus';

describe('Focus Mode site list', () => {
  it.each([
    ['youtube.com', 'youtube.com'],
    ['https://www.YouTube.com/watch?v=1', 'youtube.com'],
    ['  reddit.com/r/x ', 'reddit.com'],
    ['localhost', 'localhost'],
    ['not a site', null],
    ['', null],
    ['javascript:alert(1)', null],
  ])('normalises %j to %j', (raw, expected) => {
    expect(normaliseSite(raw)).toBe(expected);
  });

  it('parses a typed list, dropping junk and repeats', () => {
    expect(parseSiteList('youtube.com\nwww.youtube.com, reddit.com\n\nnope nope')).toEqual([
      'youtube.com',
      'reddit.com',
    ]);
  });

  it('blocks a site and its subdomains, not look-alikes', () => {
    const sites = ['youtube.com'];
    expect(isBlockedUrl('https://youtube.com/', sites)).toBe(true);
    expect(isBlockedUrl('https://m.youtube.com/watch', sites)).toBe(true);
    expect(isBlockedUrl('https://notyoutube.com/', sites)).toBe(false);
    expect(isBlockedUrl('https://youtube.com.evil.net/', sites)).toBe(false);
    expect(isBlockedUrl('https://example.com/?q=youtube.com', sites)).toBe(false);
    expect(isBlockedUrl('https://youtube.com/', [])).toBe(false);
  });

  it('accepts only clean lists over IPC', () => {
    expect(isSiteList(['youtube.com'])).toBe(true);
    expect(isSiteList(['https://youtube.com'])).toBe(false);
    expect(isSiteList('youtube.com')).toBe(false);
  });
});

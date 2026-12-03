import { describe, expect, it } from 'vitest';
import { canBackToStart, canForwardFromStart } from '../../src/renderer/lib/destinations';

describe('Back to the Start page', () => {
  it('is on for the first page of a tab opened from the Start page', () => {
    expect(canBackToStart({ currentIndex: 0 }, 'web')).toBe(true);
  });

  it('is off past the first page: the engine handles that Back', () => {
    expect(canBackToStart({ currentIndex: 2 }, 'web')).toBe(false);
  });

  it('is off for a tab opened by a link, which never showed the Start page', () => {
    expect(canBackToStart({ currentIndex: 0, openerTabId: 'tab-1' }, 'web')).toBe(false);
  });

  it('is off when no page is showing', () => {
    expect(canBackToStart({ currentIndex: -1 }, 'web')).toBe(false);
    expect(canBackToStart({ currentIndex: 0 }, 'start')).toBe(false);
    expect(canBackToStart(null, 'web')).toBe(false);
  });
});

describe('Forward from the Start page', () => {
  it('returns to the first page that Back left', () => {
    expect(canForwardFromStart({ currentIndex: 0 }, 'start')).toBe(true);
  });

  it('is off for a new tab with no page yet', () => {
    expect(canForwardFromStart({ currentIndex: -1 }, 'start')).toBe(false);
  });

  it('is off when a webpage is already showing', () => {
    expect(canForwardFromStart({ currentIndex: 0 }, 'web')).toBe(false);
  });
});

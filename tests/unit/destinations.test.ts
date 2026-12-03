import { describe, expect, it } from 'vitest';
import {
  canBackToOpener,
  canBackToStart,
  canForwardFromStart,
} from '../../src/renderer/lib/destinations';

const open = { 'tab-1': {}, 'tab-2': {} };

describe('Back to the Start page', () => {
  it('is on for the first page of a tab opened from the Start page', () => {
    expect(canBackToStart({ currentIndex: 0 }, 'web', open)).toBe(true);
  });

  it('is off past the first page: the engine handles that Back', () => {
    expect(canBackToStart({ currentIndex: 2 }, 'web', open)).toBe(false);
  });

  it('is off for a tab whose opener is still open: Back returns there instead', () => {
    expect(canBackToStart({ currentIndex: 0, openerTabId: 'tab-1' }, 'web', open)).toBe(false);
  });

  it('is on for a tab whose opener was closed, which has nowhere else to go', () => {
    expect(canBackToStart({ currentIndex: 0, openerTabId: 'tab-9' }, 'web', open)).toBe(true);
  });

  it('is off when no page is showing', () => {
    expect(canBackToStart({ currentIndex: -1 }, 'web', open)).toBe(false);
    expect(canBackToStart({ currentIndex: 0 }, 'start', open)).toBe(false);
    expect(canBackToStart(null, 'web', open)).toBe(false);
  });
});

describe('Back to the tab that opened this one', () => {
  it('is on for the first page of a tab a link opened', () => {
    expect(canBackToOpener({ currentIndex: 0, openerTabId: 'tab-1' }, 'web', open)).toBe(true);
  });

  it('is off once the tab has moved on: Back steps through its own pages first', () => {
    expect(canBackToOpener({ currentIndex: 1, openerTabId: 'tab-1' }, 'web', open)).toBe(false);
  });

  it('is off when the opener has been closed', () => {
    expect(canBackToOpener({ currentIndex: 0, openerTabId: 'tab-9' }, 'web', open)).toBe(false);
  });

  it('is off for a tab with no opener, or on an ORBIS page', () => {
    expect(canBackToOpener({ currentIndex: 0 }, 'web', open)).toBe(false);
    expect(canBackToOpener({ currentIndex: 0, openerTabId: 'tab-1' }, 'start', open)).toBe(false);
  });

  it('never applies together with Back to the Start page', () => {
    for (const openerTabId of [undefined, 'tab-1', 'tab-9']) {
      for (const currentIndex of [-1, 0, 1]) {
        const tab = { currentIndex, openerTabId };
        expect(canBackToOpener(tab, 'web', open) && canBackToStart(tab, 'web', open)).toBe(false);
      }
    }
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

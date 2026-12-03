import { describe, expect, it } from 'vitest';
import { IntentRegistry, sameTarget } from '../../src/main/engine/intents';
import { fakeClock } from '../../src/main/engine/clock';

describe('IntentRegistry — the feedback-loop guard', () => {
  it('claims a navigation the engine caused', () => {
    const r = new IntentRegistry(fakeClock());
    r.expect('tab-1', 'history');
    expect(r.claim('tab-1')).not.toBeNull();
  });

  it('does not claim a navigation the page caused', () => {
    const r = new IntentRegistry(fakeClock());
    expect(r.claim('tab-1', 'https://a.com/')).toBeNull();
  });

  it('consumes an expectation exactly once', () => {
    const r = new IntentRegistry(fakeClock());
    r.expect('tab-1', 'history');
    expect(r.claim('tab-1')).not.toBeNull();
    // A second event for the same tab is a genuine page navigation.
    expect(r.claim('tab-1')).toBeNull();
  });

  it('keeps expectations per tab', () => {
    const r = new IntentRegistry(fakeClock());
    r.expect('tab-1', 'history');
    expect(r.claim('tab-2')).toBeNull();
    expect(r.claim('tab-1')).not.toBeNull();
  });

  it('matches a load by URL even across a trailing-slash difference', () => {
    const r = new IntentRegistry(fakeClock());
    r.expect('tab-1', 'load', 'https://example.com/docs');
    const claimed = r.claim('tab-1', 'https://example.com/docs/');
    expect(claimed?.kind).toBe('load');
  });

  it('expires a stale expectation so it cannot swallow a later real navigation', () => {
    // step 1000ms per read, ttl 2500ms: the expectation is stale within 3 reads.
    const r = new IntentRegistry(fakeClock(0, 1000), 2500);
    r.expect('tab-1', 'history');
    r.pendingCount();
    r.pendingCount();
    r.pendingCount();
    expect(r.claim('tab-1')).toBeNull();
  });

  it('clears everything for a closed tab', () => {
    const r = new IntentRegistry(fakeClock());
    r.expect('tab-1', 'history');
    r.clearTab('tab-1');
    expect(r.pendingCount('tab-1')).toBe(0);
  });
});

describe('sameTarget', () => {
  it.each([
    ['https://a.com/x', 'https://a.com/x/', true],
    ['https://a.com/x', 'https://a.com/y', false],
    ['https://a.com/', 'https://a.com/', true],
    ['https://a.com/?q=1', 'https://a.com/?q=2', false],
  ])('%s vs %s -> %s', (a, b, expected) => {
    expect(sameTarget(a, b)).toBe(expected);
  });
});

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

describe("IntentRegistry — never swallowing the page's own navigations", () => {
  it('does not claim a different URL, even while an engine load is pending', () => {
    // An engine load of /slow is in flight; the page meanwhile changes its
    // #hash or pushState. That is the page's own navigation.
    const r = new IntentRegistry(fakeClock());
    r.expect('tab-1', 'load', 'https://a.com/slow');
    expect(r.claim('tab-1', 'https://a.com/page#part2')).toBeNull();
    expect(r.claim('tab-1', 'https://a.com/pushed')).toBeNull();
    expect(r.pendingCount('tab-1')).toBe(1);
  });

  it('follows a redirect chain without leaving anything behind', () => {
    const r = new IntentRegistry(fakeClock());
    r.expect('tab-1', 'load', 'https://a.com/chain');
    expect(r.retarget('tab-1', 'https://a.com/redir')).toBe(true);
    expect(r.retarget('tab-1', 'https://a.com/b')).toBe(true);
    expect(r.claim('tab-1', 'https://a.com/b')?.kind).toBe('load');
    expect(r.pendingCount('tab-1')).toBe(0);
    // So a link click that follows is the page's, not ours.
    expect(r.claim('tab-1', 'https://a.com/links')).toBeNull();
  });

  it('reports a redirect of a navigation the page started as not ours', () => {
    const r = new IntentRegistry(fakeClock());
    expect(r.retarget('tab-1', 'https://a.com/b')).toBe(false);
    r.expect('tab-1', 'reload', 'https://a.com/x');
    expect(r.retarget('tab-1', 'https://a.com/b')).toBe(false);
  });

  it('hands back how to undo a load that never arrived', () => {
    const r = new IntentRegistry(fakeClock());
    r.expect('tab-1', 'load', 'https://a.com/slow', { entryId: 'entry-7' });
    expect(r.claim('tab-1', 'https://a.com/slow')?.onAbort).toEqual({ entryId: 'entry-7' });
  });

  it('takes a cancelled load\'s expectation once, and not after it was claimed', () => {
    const r = new IntentRegistry(fakeClock());
    const stopped = r.expect('tab-1', 'load', 'https://a.com/slow', { entryId: 'entry-7' });
    expect(r.take('tab-1', stopped.token)?.onAbort?.entryId).toBe('entry-7');
    expect(r.take('tab-1', stopped.token)).toBeNull();

    const arrived = r.expect('tab-1', 'load', 'https://a.com/ok');
    r.claim('tab-1', 'https://a.com/ok');
    expect(r.take('tab-1', arrived.token)).toBeNull();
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

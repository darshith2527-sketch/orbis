import { describe, expect, it } from 'vitest';
import { BrowserEngine, LOG_CAP, type Action } from '../../src/main/engine/dispatcher';
import { fakeClock } from '../../src/main/engine/clock';
import { activeTab } from '../../src/main/engine/state';
import { validate } from '../../src/main/engine/validator';

const engine = () => new BrowserEngine(fakeClock());

describe('action logging', () => {
  it('keeps only the newest records, while the count of all actions keeps rising', () => {
    const e = engine();
    for (let i = 0; i < LOG_CAP * 2; i++) e.dispatch({ type: 'NAVIGATED', url: `site${i}.com` });
    const s = e.getState();
    expect(s.log).toHaveLength(LOG_CAP);
    expect(s.nextLogSeq - 1).toBe(LOG_CAP * 2 + 1); // and INIT
    expect(s.log.at(-1)!.seq).toBe(LOG_CAP * 2 + 1);
    // Still contiguous: the window is the newest records, nothing in between dropped.
    s.log.forEach((r, i) => i > 0 && expect(r.seq).toBe(s.log[i - 1].seq + 1));
    // History is the engine's own and is not touched by the log's limit.
    expect(activeTab(s)!.entries).toHaveLength(LOG_CAP * 2);
  });

  it('logs an INIT record at boot', () => {
    const e = engine();
    expect(e.getState().log).toHaveLength(1);
    expect(e.getState().log[0].action).toBe('INIT');
    expect(e.getState().log[0].validation.ok).toBe(true);
  });

  it('appends exactly one record per successful action', () => {
    const e = engine();
    const before = e.getState().log.length;
    e.dispatch({ type: 'NAVIGATED', url: 'a.com' });
    expect(e.getState().log).toHaveLength(before + 1);
  });

  it('appends exactly one record per refused action too', () => {
    const e = engine();
    const before = e.getState().log.length;
    e.dispatch({ type: 'BACK' });
    const log = e.getState().log;
    expect(log).toHaveLength(before + 1);
    expect(log.at(-1)!.outcome).toBe('REFUSED');
    expect(log.at(-1)!.reason).toBe('NO_PREVIOUS_PAGE');
  });

  it('keeps sequence numbers contiguous from 1 — a gap would mean a dropped action', () => {
    const e = engine();
    const actions: Action[] = [
      { type: 'NAVIGATED', url: 'a.com' },
      { type: 'BACK' },
      { type: 'NAVIGATED', url: 'b.com' },
      { type: 'TAB_CREATED' },
      { type: 'FORWARD' },
      { type: 'RELOADED' },
    ];
    for (const a of actions) e.dispatch(a);

    const seqs = e.getState().log.map((r) => r.seq);
    expect(seqs).toEqual(Array.from({ length: seqs.length }, (_, i) => i + 1));
  });

  it('carries a before/after summary and a validation verdict on every record', () => {
    const e = engine();
    e.dispatch({ type: 'NAVIGATED', url: 'a.com' });
    const r = e.getState().log.at(-1)!;

    expect(r.before).toEqual(expect.objectContaining({ historyLength: 0, currentIndex: -1 }));
    expect(r.after).toEqual(expect.objectContaining({ historyLength: 1, currentIndex: 0 }));
    expect(r.validation.ok).toBe(true);
    expect(typeof r.timestamp).toBe('number');
  });

  it('reports discardedCount on every visit, so truncation is visible as data', () => {
    const e = engine();
    for (const u of ['a.com', 'b.com', 'c.com']) e.dispatch({ type: 'NAVIGATED', url: u });
    e.dispatch({ type: 'BACK' });
    e.dispatch({ type: 'BACK' });
    e.dispatch({ type: 'NAVIGATED', url: 'z.com' });

    const visits = e.getState().log.filter((r) => r.action === 'NAVIGATED' && r.outcome === 'OK');
    expect(visits.map((r) => r.detail?.discardedCount)).toEqual([0, 0, 0, 2]);
  });

  it('does not log webpage titles or URLs into params for refused actions it never ran', () => {
    const e = engine();
    e.dispatch({ type: 'BACK' });
    expect(e.getState().log.at(-1)!.detail).toBeUndefined();
  });
});

describe('rollback', () => {
  it('never commits a state the validator rejects', () => {
    // Boot from a deliberately corrupt state: the marker points past the end.
    const good = new BrowserEngine(fakeClock());
    good.dispatch({ type: 'NAVIGATED', url: 'a.com' });
    const corrupt = structuredClone(good.getState());
    corrupt.tabs[corrupt.activeTabId!].currentIndex = 7;

    const r = validate(corrupt);
    expect(r.ok).toBe(false);
    expect(r.failures.map((f) => f.id)).toContain('I4');

    // The engine records the bad boot state rather than pretending it is fine.
    const e = new BrowserEngine(fakeClock(), corrupt);
    expect(e.getState().log.at(-1)!.outcome).toBe('ROLLED_BACK');
  });
});

describe('every action keeps the state consistent (property check)', () => {
  it('validation passes after 300 random valid actions', () => {
    const e = engine();
    const urls = ['a.com', 'b.com', 'c.com', 'd.com', 'e.com'];
    let seed = 42;
    const rand = (n: number) => {
      // Deterministic LCG, so a failure is reproducible.
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed % n;
    };

    const trail: string[] = [];
    for (let i = 0; i < 300; i += 1) {
      const order = e.getState().tabOrder;
      const pick = rand(9);
      let action: Action;
      switch (pick) {
        case 0:
        case 1:
        case 2:
          action = { type: 'NAVIGATED', url: urls[rand(urls.length)] };
          break;
        case 3:
        case 4:
          action = { type: 'BACK' };
          break;
        case 5:
          action = { type: 'FORWARD' };
          break;
        case 6:
          action = { type: 'RELOADED' };
          break;
        case 7:
          action = { type: 'TAB_CREATED' };
          break;
        default:
          action = { type: 'TAB_SWITCHED', tabId: order[rand(order.length)] };
      }
      trail.push(JSON.stringify(action));
      const { record } = e.dispatch(action);
      if (!record.validation.ok) {
        throw new Error(
          `validation failed at step ${i} after ${JSON.stringify(action)}\n` +
            `failures: ${JSON.stringify(record.validation.failures)}\n` +
            `trail: ${trail.slice(-10).join(' ')}`,
        );
      }
    }

    expect(e.getState().log.every((r) => r.validation.ok)).toBe(true);
    expect(validate(e.getState()).ok).toBe(true);
  });

  it('survives interleaved closes without corrupting the active pointer', () => {
    const e = engine();
    for (let i = 0; i < 20; i += 1) {
      e.dispatch({ type: 'TAB_CREATED' });
      e.dispatch({ type: 'NAVIGATED', url: `site${i}.com` });
    }
    while (e.getState().tabOrder.length > 1) {
      const victim = e.getState().tabOrder[0];
      const { record } = e.dispatch({ type: 'TAB_CLOSED', tabId: victim });
      expect(record.validation.ok).toBe(true);
    }
    expect(validate(e.getState()).ok).toBe(true);
    expect(e.getState().tabs[e.getState().activeTabId!]).toBeDefined();
  });

  it('ten rapid alternating clicks lose no action', () => {
    const e = engine();
    for (const u of ['a.com', 'b.com', 'c.com']) e.dispatch({ type: 'NAVIGATED', url: u });
    const before = e.getState().log.length;
    for (let i = 0; i < 10; i += 1) e.dispatch({ type: i % 2 === 0 ? 'BACK' : 'FORWARD' });
    expect(e.getState().log).toHaveLength(before + 10);
    expect(activeTab(e.getState())!.currentIndex).toBe(2);
  });
});

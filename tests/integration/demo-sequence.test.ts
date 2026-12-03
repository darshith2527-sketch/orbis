import { describe, expect, it } from 'vitest';
import { BrowserEngine } from '../../src/main/engine/dispatcher';
import { fakeClock } from '../../src/main/engine/clock';
import { activeTab, canGoForward } from '../../src/main/engine/state';
import { validate } from '../../src/main/engine/validator';

/**
 * The demo sequence, asserted step by step.
 *
 * This is the test that stands behind the live demonstration: if it is green,
 * the sequence shown to an evaluator cannot behave differently.
 */
describe('the full demo sequence', () => {
  it('matches the documented trace row for row', () => {
    const e = new BrowserEngine(fakeClock());
    const t1 = e.getState().activeTabId!;

    // 1. open a second tab
    const t2 = e.dispatch({ type: 'TAB_CREATED' }).record.detail!.tabId as string;
    expect(e.getState().activeTabId).toBe(t2);

    // 2-4. visit A, B, C in tab 2
    for (const u of ['a.com', 'b.com', 'c.com']) e.dispatch({ type: 'NAVIGATED', url: u });
    expect(activeTab(e.getState())!.currentIndex).toBe(2);

    // 5-6. back twice
    e.dispatch({ type: 'BACK' });
    e.dispatch({ type: 'BACK' });
    expect(activeTab(e.getState())!.currentIndex).toBe(0);
    expect(activeTab(e.getState())!.entries).toHaveLength(3);

    // 7. switch to tab 1 — the whole inspector changes, no history moves
    e.dispatch({ type: 'TAB_SWITCHED', tabId: t1 });
    expect(activeTab(e.getState())!.entries).toHaveLength(0);

    // 8. back in tab 1 is refused, but still logs and still validates
    const refused = e.dispatch({ type: 'BACK' }).record;
    expect(refused.outcome).toBe('REFUSED');
    expect(refused.validation.ok).toBe(true);

    // 9. back to tab 2, untouched
    e.dispatch({ type: 'TAB_SWITCHED', tabId: t2 });
    expect(activeTab(e.getState())!.currentIndex).toBe(0);

    // 10. visit D — the money shot
    const visit = e.dispatch({ type: 'NAVIGATED', url: 'd.com' }).record;
    expect(visit.detail?.discardedCount).toBe(2);
    expect(activeTab(e.getState())!.entries.map((x) => x.title)).toEqual(['a.com', 'd.com']);
    expect(canGoForward(activeTab(e.getState()))).toBe(false);

    // tab 1 was never touched throughout
    expect(e.getState().tabs[t1].entries).toHaveLength(0);
    expect(e.getState().tabs[t1].currentIndex).toBe(-1);

    // every action validated, and sequence numbers are unbroken
    expect(e.getState().log.every((r) => r.validation.ok)).toBe(true);
    expect(e.getState().log.map((r) => r.seq)).toEqual(
      Array.from({ length: e.getState().log.length }, (_, i) => i + 1),
    );
    expect(validate(e.getState()).ok).toBe(true);
  });

  it('a full session survives being serialised and rehydrated', () => {
    const e = new BrowserEngine(fakeClock());
    for (const u of ['a.com', 'b.com', 'c.com']) e.dispatch({ type: 'NAVIGATED', url: u });
    e.dispatch({ type: 'BACK' });
    e.dispatch({ type: 'TAB_CREATED' });
    e.dispatch({ type: 'NAVIGATED', url: 'x.com' });

    // Plain JSON by design: this is what makes persistence and logging free.
    const json = JSON.stringify(e.getState());
    const restored = new BrowserEngine(fakeClock(), JSON.parse(json));

    expect(validate(restored.getState()).ok).toBe(true);
    expect(restored.getState().tabOrder).toEqual(e.getState().tabOrder);

    // The rehydrated tab-1 path is genuinely navigable, markers and all: it had
    // three entries with the marker pulled back to index 1.
    const firstTab = restored.getState().tabOrder[0];
    restored.dispatch({ type: 'TAB_SWITCHED', tabId: firstTab });
    expect(activeTab(restored.getState())!.entries).toHaveLength(3);
    expect(activeTab(restored.getState())!.currentIndex).toBe(1);
    expect(restored.dispatch({ type: 'BACK' }).record.outcome).toBe('OK');
    expect(activeTab(restored.getState())!.currentIndex).toBe(0);

    // And the tab that was active at serialisation time still refuses Back,
    // because it only ever had one entry.
    const lastTab = restored.getState().tabOrder.at(-1)!;
    restored.dispatch({ type: 'TAB_SWITCHED', tabId: lastTab });
    expect(restored.dispatch({ type: 'BACK' }).record.reason).toBe('NO_PREVIOUS_PAGE');
  });
});

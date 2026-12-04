import { describe, expect, it } from 'vitest';
import { BrowserEngine } from '../../src/main/engine/dispatcher';
import { fakeClock } from '../../src/main/engine/clock';
import { tabsIn } from '../../src/main/engine/tabs';
import { validate } from '../../src/main/engine/validator';
import { fromSnapshot, toSnapshot } from '../../src/main/persistence/session';

const engine = () => new BrowserEngine(fakeClock());
const ok = (e: BrowserEngine) => e.getState().log.every((r) => r.validation.ok);
const strip = (e: BrowserEngine) => tabsIn(e.getState(), e.getState().activeWorkspaceId);

describe('workspaces', () => {
  it('a fresh profile has one workspace, Personal, holding the first tab', () => {
    const s = engine().getState();
    expect(s.workspaceOrder).toEqual(['ws-1']);
    expect(s.workspaces['ws-1'].name).toBe('Personal');
    expect(s.tabs['tab-1'].workspaceId).toBe('ws-1');
    expect(validate(s).ok).toBe(true);
  });

  it('creating a workspace gives it one empty tab and switches to it', () => {
    const e = engine();
    e.dispatch({ type: 'NAVIGATED', url: 'https://a.com' });
    const { record } = e.dispatch({ type: 'WORKSPACE_CREATED', name: '  Thesis  ' });
    const s = e.getState();
    expect(record.outcome).toBe('OK');
    expect(s.activeWorkspaceId).toBe('ws-2');
    expect(s.workspaces['ws-2'].name).toBe('Thesis');
    expect(strip(e)).toEqual(['tab-2']);
    expect(s.tabs['tab-2'].entries).toEqual([]);
    expect(s.workspaces['ws-2'].color).not.toBe(s.workspaces['ws-1'].color);
    expect(ok(e)).toBe(true);
  });

  it('refuses an empty or overlong name', () => {
    const e = engine();
    expect(e.dispatch({ type: 'WORKSPACE_CREATED', name: '   ' }).record.reason).toBe(
      'INVALID_NAME',
    );
    expect(e.dispatch({ type: 'WORKSPACE_CREATED', name: 'x'.repeat(41) }).record.reason).toBe(
      'INVALID_NAME',
    );
    expect(e.getState().workspaceOrder).toHaveLength(1);
  });

  it('new tabs open in the active workspace; tabs opened from a tab stay with it', () => {
    const e = engine();
    e.dispatch({ type: 'WORKSPACE_CREATED', name: 'Work' }); // tab-2 in ws-2
    e.dispatch({ type: 'TAB_CREATED' }); // tab-3 in ws-2
    e.dispatch({ type: 'TAB_CREATED', openerTabId: 'tab-1', activate: false }); // tab-4, from tab-1
    const s = e.getState();
    expect(s.tabs['tab-3'].workspaceId).toBe('ws-2');
    expect(s.tabs['tab-4'].workspaceId).toBe('ws-1');
    expect(s.activeWorkspaceId).toBe('ws-2');
    expect(ok(e)).toBe(true);
  });

  it('switching returns to the tab last used there, with every history intact', () => {
    const e = engine();
    e.dispatch({ type: 'NAVIGATED', url: 'https://a.com' });
    e.dispatch({ type: 'NAVIGATED', url: 'https://b.com' });
    e.dispatch({ type: 'BACK' }); // tab-1 at a.com, b.com ahead
    e.dispatch({ type: 'WORKSPACE_CREATED', name: 'Work' });
    e.dispatch({ type: 'NAVIGATED', url: 'https://c.com' });

    e.dispatch({ type: 'WORKSPACE_SWITCHED', workspaceId: 'ws-1' });
    let s = e.getState();
    expect(s.activeTabId).toBe('tab-1');
    expect(s.tabs['tab-1'].currentIndex).toBe(0);
    expect(s.tabs['tab-1'].entries).toHaveLength(2);
    expect(e.dispatch({ type: 'FORWARD' }).record.outcome).toBe('OK');

    e.dispatch({ type: 'WORKSPACE_SWITCHED', workspaceId: 'ws-2' });
    s = e.getState();
    expect(s.activeTabId).toBe('tab-2');
    expect(s.tabs['tab-2'].entries.map((x) => x.url)).toEqual(['https://c.com/']);
    expect(ok(e)).toBe(true);
  });

  it('switching to a tab in another workspace switches workspace too', () => {
    const e = engine();
    e.dispatch({ type: 'WORKSPACE_CREATED', name: 'Work' });
    e.dispatch({ type: 'TAB_SWITCHED', tabId: 'tab-1' });
    expect(e.getState().activeWorkspaceId).toBe('ws-1');
    expect(ok(e)).toBe(true);
  });

  it("protects each workspace's last tab", () => {
    const e = engine();
    e.dispatch({ type: 'WORKSPACE_CREATED', name: 'Work' });
    expect(e.dispatch({ type: 'TAB_CLOSED', tabId: 'tab-2' }).record.reason).toBe(
      'CANNOT_CLOSE_LAST_TAB',
    );
    expect(e.dispatch({ type: 'TAB_CLOSED', tabId: 'tab-1' }).record.reason).toBe(
      'CANNOT_CLOSE_LAST_TAB',
    );
  });

  it('closing the active tab picks a neighbour in the same workspace', () => {
    const e = engine();
    e.dispatch({ type: 'TAB_CREATED' }); // tab-2 in ws-1
    e.dispatch({ type: 'WORKSPACE_CREATED', name: 'Work' }); // tab-3 in ws-2
    e.dispatch({ type: 'TAB_CREATED' }); // tab-4 in ws-2, active
    e.dispatch({ type: 'TAB_CLOSED', tabId: 'tab-4' });
    expect(e.getState().activeTabId).toBe('tab-3');
    expect(ok(e)).toBe(true);
  });

  it('renames and recolours', () => {
    const e = engine();
    e.dispatch({ type: 'WORKSPACE_RENAMED', workspaceId: 'ws-1', name: 'Home', color: 'green' });
    expect(e.getState().workspaces['ws-1']).toMatchObject({ name: 'Home', color: 'green' });
    expect(
      e.dispatch({ type: 'WORKSPACE_RENAMED', workspaceId: 'ws-9', name: 'x' }).record.reason,
    ).toBe('NO_SUCH_WORKSPACE');
  });

  it('deleting a workspace closes its tabs and moves to the neighbour; the last one stays', () => {
    const e = engine();
    e.dispatch({ type: 'WORKSPACE_CREATED', name: 'Work' }); // tab-2
    e.dispatch({ type: 'TAB_CREATED', openerTabId: 'tab-1' }); // tab-3, ws-1, relationship to tab-1
    e.dispatch({ type: 'WORKSPACE_SWITCHED', workspaceId: 'ws-2' });
    const { record } = e.dispatch({ type: 'WORKSPACE_DELETED', workspaceId: 'ws-2' });
    const s = e.getState();
    expect(record.detail?.closedTabIds).toEqual(['tab-2']);
    expect(s.workspaceOrder).toEqual(['ws-1']);
    expect(s.tabs['tab-2']).toBeUndefined();
    expect(s.activeWorkspaceId).toBe('ws-1');
    expect(s.activeTabId).toBe('tab-3');
    expect(e.dispatch({ type: 'WORKSPACE_DELETED', workspaceId: 'ws-1' }).record.reason).toBe(
      'CANNOT_DELETE_LAST_WORKSPACE',
    );
    expect(ok(e)).toBe(true);
  });

  it('moving a tab keeps its history and leaves the user in their workspace', () => {
    const e = engine();
    e.dispatch({ type: 'NAVIGATED', url: 'https://a.com' });
    e.dispatch({ type: 'TAB_CREATED' }); // tab-2, active
    e.dispatch({ type: 'NAVIGATED', url: 'https://b.com' });
    e.dispatch({ type: 'WORKSPACE_CREATED', name: 'Work' }); // ws-2, tab-3
    e.dispatch({ type: 'WORKSPACE_SWITCHED', workspaceId: 'ws-1' }); // back on tab-2

    e.dispatch({ type: 'TAB_MOVED', tabId: 'tab-2', workspaceId: 'ws-2' });
    const s = e.getState();
    expect(s.tabs['tab-2'].workspaceId).toBe('ws-2');
    expect(s.tabs['tab-2'].entries.map((x) => x.url)).toEqual(['https://b.com/']);
    expect(s.activeWorkspaceId).toBe('ws-1');
    expect(s.activeTabId).toBe('tab-1');
    // A moved tab joins the end of the other workspace's strip.
    expect(tabsIn(s, 'ws-2')).toEqual(['tab-3', 'tab-2']);
    expect(
      e.dispatch({ type: 'TAB_MOVED', tabId: 'tab-1', workspaceId: 'ws-2' }).record.reason,
    ).toBe('CANNOT_CLOSE_LAST_TAB');
    expect(ok(e)).toBe(true);
  });
});

describe('I11 catches broken workspace states', () => {
  const base = () => structuredClone(engine().getState());

  it('a tab in a workspace that does not exist', () => {
    const s = base();
    s.tabs['tab-1'].workspaceId = 'ws-9';
    expect(validate(s).failures.map((f) => f.id)).toContain('I11');
  });

  it('a workspace with no tabs', () => {
    const s = base();
    s.workspaces['ws-2'] = {
      id: 'ws-2',
      name: 'Empty',
      color: 'blue',
      lastActiveTabId: 'tab-1',
      createdAt: 1,
    };
    s.workspaceOrder.push('ws-2');
    expect(validate(s).failures.map((f) => f.id)).toContain('I11');
  });

  it('an active tab outside the active workspace', () => {
    const e = engine();
    e.dispatch({ type: 'WORKSPACE_CREATED', name: 'Work' });
    const s = structuredClone(e.getState());
    s.activeTabId = 'tab-1';
    expect(validate(s).failures.map((f) => f.id)).toContain('I11');
  });
});

describe('workspaces persist', () => {
  it('round-trip through a session snapshot', () => {
    const e = engine();
    e.dispatch({ type: 'NAVIGATED', url: 'https://a.com' });
    e.dispatch({ type: 'WORKSPACE_CREATED', name: 'Work' });
    const back = fromSnapshot(JSON.parse(JSON.stringify(toSnapshot(e.getState(), 1))))!;
    expect(back.workspaceOrder).toEqual(['ws-1', 'ws-2']);
    expect(back.activeWorkspaceId).toBe('ws-2');
    expect(back.nextWorkspaceSeq).toBe(3);
    const restored = new BrowserEngine(fakeClock(), back);
    restored.dispatch({ type: 'WORKSPACE_CREATED', name: 'Next' });
    expect(restored.getState().workspaceOrder).toEqual(['ws-1', 'ws-2', 'ws-3']);
  });

  it('a version-1 session migrates into one Personal workspace', () => {
    const e = engine();
    e.dispatch({ type: 'NAVIGATED', url: 'https://a.com' });
    e.dispatch({ type: 'TAB_CREATED' });
    const v2 = toSnapshot(e.getState(), 1) as unknown as Record<string, unknown>;
    const v1: Record<string, unknown> = { ...v2, version: 1 };
    // Everything later versions added goes: workspaces (2) and tab groups (3).
    for (const k of [
      'workspaces',
      'workspaceOrder',
      'activeWorkspaceId',
      'nextWorkspaceSeq',
      'groups',
      'nextGroupSeq',
    ])
      delete v1[k];
    for (const t of Object.values(v1.tabs as Record<string, Record<string, unknown>>))
      delete t.workspaceId;

    const s = fromSnapshot(JSON.parse(JSON.stringify(v1)))!;
    expect(s).not.toBeNull();
    expect(s.workspaceOrder).toEqual(['ws-1']);
    expect(s.workspaces['ws-1']).toMatchObject({ name: 'Personal', lastActiveTabId: 'tab-2' });
    expect(Object.values(s.tabs).every((t) => t.workspaceId === 'ws-1')).toBe(true);
  });
});

import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BrowserEngine } from '../../src/main/engine/dispatcher';
import { fakeClock } from '../../src/main/engine/clock';
import { validate } from '../../src/main/engine/validator';
import { SnapshotStore } from '../../src/main/persistence/snapshots';

const ok = (e: BrowserEngine) => e.getState().log.every((r) => r.validation.ok);

/** Two tabs in a group in one workspace, a third tab in a second workspace. */
function session(): BrowserEngine {
  const e = new BrowserEngine(fakeClock());
  e.dispatch({ type: 'NAVIGATED', url: 'https://a.com' });
  e.dispatch({ type: 'NAVIGATED', url: 'https://a.com/2' });
  e.dispatch({ type: 'TAB_CREATED', openerTabId: 'tab-1' });
  e.dispatch({ type: 'NAVIGATED', url: 'https://b.com' });
  e.dispatch({ type: 'GROUP_CREATED', tabIds: ['tab-1', 'tab-2'], name: 'Reading' });
  e.dispatch({ type: 'WORKSPACE_CREATED', name: 'Work' });
  e.dispatch({ type: 'NAVIGATED', url: 'https://c.com' });
  return e;
}

describe('restoring a snapshot', () => {
  it('adds the snapshot beside what is open, with fresh ids', () => {
    const e = session();
    const snap = structuredClone(e.getState());
    const before = Object.keys(e.getState().tabs);
    const { record } = e.dispatch({ type: 'SESSION_RESTORED', snapshot: snap, mode: 'add' });
    const s = e.getState();
    expect(record.outcome).toBe('OK');
    expect(s.tabOrder).toHaveLength(6);
    for (const id of before) expect(s.tabs[id]).toBeDefined();
    expect(s.workspaceOrder).toHaveLength(4);
    const names = s.workspaceOrder.map((w) => s.workspaces[w].name);
    expect(names.slice(2)).toEqual([`${names[0]} (restored)`, 'Work (restored)']);
    expect(Object.keys(s.groups)).toHaveLength(2);
    expect(ok(e)).toBe(true);
    expect(validate(s).ok).toBe(true);
  });

  it('keeps each tab path and position, marks visits as copies and links openers', () => {
    const e = session();
    const snap = structuredClone(e.getState());
    e.dispatch({ type: 'SESSION_RESTORED', snapshot: snap, mode: 'add' });
    const s = e.getState();
    const copy = s.tabs['tab-4']; // the restored tab-1
    expect(copy.entries.map((x) => x.url)).toEqual(['https://a.com/', 'https://a.com/2']);
    expect(copy.currentIndex).toBe(1);
    expect(copy.entries[0].copyOf).toBe(snap.tabs['tab-1'].entries[0].id);
    expect(s.tabs['tab-5'].openerTabId).toBe('tab-4');
    expect(s.tabs['tab-5'].groupId).toBe(copy.groupId);
    // It returns to the snapshot's active workspace and tab.
    expect(s.activeTabId).toBe('tab-6');
    expect(s.workspaces[s.activeWorkspaceId].name).toBe('Work (restored)');
  });

  it('replaces the session and reports the closed tabs', () => {
    const e = session();
    const snap = structuredClone(e.getState());
    e.dispatch({ type: 'NAVIGATED', url: 'https://later.com' });
    const { record } = e.dispatch({ type: 'SESSION_RESTORED', snapshot: snap, mode: 'replace' });
    const s = e.getState();
    expect(record.detail?.closedTabIds).toEqual(['tab-1', 'tab-2', 'tab-3']);
    expect(s.tabOrder).toEqual(['tab-4', 'tab-5', 'tab-6']);
    expect(s.workspaceOrder.map((w) => s.workspaces[w].name)).toContain('Work');
    expect(validate(s).ok).toBe(true);
    expect(ok(e)).toBe(true);
  });

  it('two restores of one snapshot stay apart', () => {
    const e = session();
    const snap = structuredClone(e.getState());
    e.dispatch({ type: 'SESSION_RESTORED', snapshot: snap, mode: 'add' });
    e.dispatch({ type: 'SESSION_RESTORED', snapshot: snap, mode: 'add' });
    const s = e.getState();
    expect(s.workspaceOrder.map((w) => s.workspaces[w].name)).toContain('Work (restored 2)');
    expect(new Set(s.tabOrder).size).toBe(9);
    expect(ok(e)).toBe(true);
  });
});

describe('snapshot store', () => {
  let dir: string;
  let t = 1000;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'orbis-snap-'));
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));
  const store = (cap?: number) => new SnapshotStore(join(dir, 'snapshots.json'), () => t++, cap);

  it('saves, lists, reloads and restores', () => {
    const e = session();
    const a = store();
    const id = a.take(e.getState(), 'manual');
    expect(id).toBe('snap-1');
    const b = store();
    b.load();
    const [summary] = b.list();
    expect(summary).toMatchObject({ id: 'snap-1', kind: 'manual', tabCount: 3, groupCount: 1 });
    expect(summary.workspaces[1]).toMatchObject({
      name: 'Work',
      tabs: [{ url: 'https://c.com/' }],
    });
    const restored = b.state('snap-1');
    expect(restored && validate(restored).ok).toBe(true);
    expect(b.take(e.getState(), 'manual')).toBe('snap-2');
  });

  it('skips an automatic snapshot when nothing open changed', () => {
    const e = session();
    const s = store();
    expect(s.take(e.getState(), 'auto')).not.toBeNull();
    expect(s.take(e.getState(), 'auto')).toBeNull();
    expect(s.take(e.getState(), 'on-quit')).toBeNull();
    e.dispatch({ type: 'NAVIGATED', url: 'https://d.com' });
    expect(s.take(e.getState(), 'auto')).not.toBeNull();
  });

  it('skips a session with nothing loaded', () => {
    expect(store().take(new BrowserEngine(fakeClock()).getState(), 'manual')).toBeNull();
  });

  it('over the cap, drops automatic snapshots before saved ones', () => {
    const e = session();
    const s = store(2);
    s.take(e.getState(), 'manual');
    e.dispatch({ type: 'NAVIGATED', url: 'https://1.com' });
    s.take(e.getState(), 'auto');
    e.dispatch({ type: 'NAVIGATED', url: 'https://2.com' });
    s.take(e.getState(), 'auto');
    expect(s.list().map((x) => x.kind)).toEqual(['auto', 'manual']);
  });

  it('deletes one snapshot', () => {
    const s = store();
    s.take(session().getState(), 'manual');
    expect(s.remove('snap-1')).toBe(true);
    expect(s.list()).toEqual([]);
    expect(s.remove('snap-1')).toBe(false);
  });

  it('sets a damaged file aside instead of failing', () => {
    writeFileSync(join(dir, 'snapshots.json'), '{nope');
    const s = store();
    s.load();
    expect(s.list()).toEqual([]);
  });
});

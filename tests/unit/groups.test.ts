import { describe, expect, it } from 'vitest';
import { BrowserEngine } from '../../src/main/engine/dispatcher';
import { fakeClock } from '../../src/main/engine/clock';
import { tabsIn } from '../../src/main/engine/tabs';
import { validate } from '../../src/main/engine/validator';
import { fromSnapshot, toSnapshot } from '../../src/main/persistence/session';

const ok = (e: BrowserEngine) => e.getState().log.every((r) => r.validation.ok);
const strip = (e: BrowserEngine) => tabsIn(e.getState(), e.getState().activeWorkspaceId);
const group = (e: BrowserEngine, id: string) => e.getState().tabs[id].groupId;

/** Tabs tab-1..tab-n, each on its own page, tab-n active. */
function withTabs(urls: string[]): BrowserEngine {
  const e = new BrowserEngine(fakeClock());
  urls.forEach((url, i) => {
    if (i > 0) e.dispatch({ type: 'TAB_CREATED' });
    e.dispatch({ type: 'NAVIGATED', url });
  });
  return e;
}

describe('tab groups', () => {
  it('groups tabs into one run where the first of them was', () => {
    const e = withTabs(['https://a.com', 'https://b.com', 'https://c.com', 'https://d.com']);
    const { record } = e.dispatch({
      type: 'GROUP_CREATED',
      tabIds: ['tab-4', 'tab-2'],
      name: ' Reading ',
    });
    expect(record.outcome).toBe('OK');
    expect(strip(e)).toEqual(['tab-1', 'tab-2', 'tab-4', 'tab-3']);
    expect(e.getState().groups['grp-1']).toMatchObject({ name: 'Reading', collapsed: false });
    expect(group(e, 'tab-2')).toBe('grp-1');
    expect(group(e, 'tab-4')).toBe('grp-1');
    expect(ok(e)).toBe(true);
  });

  it('never touches any history', () => {
    const e = withTabs(['https://a.com', 'https://b.com']);
    const before = JSON.stringify(
      Object.values(e.getState().tabs).map((t) => [t.entries, t.currentIndex]),
    );
    e.dispatch({ type: 'GROUP_CREATED', tabIds: ['tab-1', 'tab-2'] });
    e.dispatch({
      type: 'GROUP_UPDATED',
      groupId: 'grp-1',
      collapsed: true,
      name: 'X',
      color: 'rose',
    });
    e.dispatch({ type: 'TAB_GROUPED', tabId: 'tab-1', groupId: null });
    e.dispatch({ type: 'GROUP_UNGROUPED', groupId: 'grp-1' });
    const after = JSON.stringify(
      Object.values(e.getState().tabs).map((t) => [t.entries, t.currentIndex]),
    );
    expect(after).toBe(before);
    expect(ok(e)).toBe(true);
  });

  it('adds a tab at the end of a group and takes one out to just past it', () => {
    const e = withTabs(['https://a.com', 'https://b.com', 'https://c.com', 'https://d.com']);
    e.dispatch({ type: 'GROUP_CREATED', tabIds: ['tab-1', 'tab-2', 'tab-3'] });
    e.dispatch({ type: 'TAB_GROUPED', tabId: 'tab-2', groupId: null });
    expect(strip(e)).toEqual(['tab-1', 'tab-3', 'tab-2', 'tab-4']);
    expect(group(e, 'tab-2')).toBeUndefined();
    e.dispatch({ type: 'TAB_GROUPED', tabId: 'tab-4', groupId: 'grp-1' });
    expect(strip(e)).toEqual(['tab-1', 'tab-3', 'tab-4', 'tab-2']);
    expect(ok(e)).toBe(true);
  });

  it('moves a tab between groups, and a group left empty disappears', () => {
    const e = withTabs(['https://a.com', 'https://b.com', 'https://c.com']);
    e.dispatch({ type: 'GROUP_CREATED', tabIds: ['tab-1'] });
    e.dispatch({ type: 'GROUP_CREATED', tabIds: ['tab-2', 'tab-3'] });
    e.dispatch({ type: 'TAB_GROUPED', tabId: 'tab-1', groupId: 'grp-2' });
    expect(e.getState().groups['grp-1']).toBeUndefined();
    expect(strip(e)).toEqual(['tab-2', 'tab-3', 'tab-1']);
    expect(ok(e)).toBe(true);
  });

  it('a tab opened from a grouped tab joins the group; a plain new tab does not', () => {
    const e = withTabs(['https://a.com', 'https://b.com']);
    e.dispatch({ type: 'GROUP_CREATED', tabIds: ['tab-1'] });
    e.dispatch({ type: 'TAB_CREATED', openerTabId: 'tab-1' }); // tab-3
    e.dispatch({ type: 'TAB_DUPLICATED', tabId: 'tab-1' }); // tab-4
    e.dispatch({ type: 'TAB_CREATED' }); // tab-5
    expect(group(e, 'tab-3')).toBe('grp-1');
    expect(group(e, 'tab-4')).toBe('grp-1');
    expect(group(e, 'tab-5')).toBeUndefined();
    expect(ok(e)).toBe(true);
  });

  it("closing a group closes its tabs, but never the workspace's last tab", () => {
    const e = withTabs(['https://a.com', 'https://b.com', 'https://c.com']);
    e.dispatch({ type: 'GROUP_CREATED', tabIds: ['tab-2', 'tab-3'] });
    e.dispatch({ type: 'GROUP_CLOSED', groupId: 'grp-1' });
    expect(strip(e)).toEqual(['tab-1']);
    expect(e.getState().activeTabId).toBe('tab-1');
    expect(e.getState().groups).toEqual({});
    e.dispatch({ type: 'GROUP_CREATED', tabIds: ['tab-1'] });
    expect(e.dispatch({ type: 'GROUP_CLOSED', groupId: 'grp-2' }).record.reason).toBe(
      'CANNOT_CLOSE_LAST_TAB',
    );
    expect(ok(e)).toBe(true);
  });

  it("closing a group's last tab removes the group", () => {
    const e = withTabs(['https://a.com', 'https://b.com']);
    e.dispatch({ type: 'GROUP_CREATED', tabIds: ['tab-2'] });
    e.dispatch({ type: 'TAB_CLOSED', tabId: 'tab-2' });
    expect(e.getState().groups).toEqual({});
    expect(ok(e)).toBe(true);
  });

  it('a tab moved to another workspace leaves its group', () => {
    const e = withTabs(['https://a.com', 'https://b.com']);
    e.dispatch({ type: 'GROUP_CREATED', tabIds: ['tab-1', 'tab-2'] });
    e.dispatch({ type: 'WORKSPACE_CREATED', name: 'Work' });
    e.dispatch({ type: 'TAB_MOVED', tabId: 'tab-2', workspaceId: 'ws-2' });
    expect(group(e, 'tab-2')).toBeUndefined();
    expect(e.getState().groups['grp-1']).toBeDefined();
    expect(ok(e)).toBe(true);
  });

  it('deleting a workspace removes its groups', () => {
    const e = withTabs(['https://a.com']);
    e.dispatch({ type: 'WORKSPACE_CREATED', name: 'Work' }); // tab-2
    e.dispatch({ type: 'GROUP_CREATED', tabIds: ['tab-2'] });
    e.dispatch({ type: 'WORKSPACE_DELETED', workspaceId: 'ws-2' });
    expect(e.getState().groups).toEqual({});
    expect(ok(e)).toBe(true);
  });

  it('refuses tabs from two workspaces, unknown groups and long names', () => {
    const e = withTabs(['https://a.com']);
    e.dispatch({ type: 'WORKSPACE_CREATED', name: 'Work' }); // tab-2
    expect(e.dispatch({ type: 'GROUP_CREATED', tabIds: ['tab-1', 'tab-2'] }).record.outcome).toBe(
      'REFUSED',
    );
    expect(
      e.dispatch({ type: 'GROUP_UPDATED', groupId: 'grp-9', collapsed: true }).record.reason,
    ).toBe('NO_SUCH_GROUP');
    expect(
      e.dispatch({ type: 'GROUP_CREATED', tabIds: ['tab-2'], name: 'x'.repeat(41) }).record.reason,
    ).toBe('INVALID_NAME');
    e.dispatch({ type: 'GROUP_CREATED', tabIds: ['tab-2'] }); // grp-1 in ws-2
    expect(
      e.dispatch({ type: 'TAB_GROUPED', tabId: 'tab-1', groupId: 'grp-1' }).record.reason,
    ).toBe('NO_SUCH_GROUP');
  });

  it('groups tabs by site, leaving lone tabs and grouped tabs alone', () => {
    const e = withTabs([
      'https://www.wiki.org/a',
      'https://news.com/1',
      'https://wiki.org/b',
      'https://solo.net',
      'https://news.com/2',
    ]);
    const { record } = e.dispatch({ type: 'TABS_GROUPED_BY_SITE' });
    const s = e.getState();
    expect(record.outcome).toBe('OK');
    expect(
      Object.values(s.groups)
        .map((g) => g.name)
        .sort(),
    ).toEqual(['news.com', 'wiki.org']);
    expect(group(e, 'tab-4')).toBeUndefined();
    expect(group(e, 'tab-1')).toBe(group(e, 'tab-3'));
    expect(group(e, 'tab-2')).toBe(group(e, 'tab-5'));
    expect(ok(e)).toBe(true);
    // Again: nothing left to group.
    expect(e.dispatch({ type: 'TABS_GROUPED_BY_SITE' }).record.detail?.noop).toBe(true);
  });

  it('catches a group whose tabs are split apart', () => {
    const e = withTabs(['https://a.com', 'https://b.com', 'https://c.com']);
    e.dispatch({ type: 'GROUP_CREATED', tabIds: ['tab-1', 'tab-2'] });
    const s = structuredClone(e.getState());
    s.tabOrder = ['tab-1', 'tab-3', 'tab-2'];
    expect(validate(s).failures.map((f) => f.id)).toContain('I12');
  });

  it('are saved and restored, and older sessions load with none', () => {
    const e = withTabs(['https://a.com', 'https://b.com']);
    e.dispatch({ type: 'GROUP_CREATED', tabIds: ['tab-1', 'tab-2'], name: 'Thesis' });
    e.dispatch({ type: 'GROUP_UPDATED', groupId: 'grp-1', collapsed: true });
    const back = fromSnapshot(JSON.parse(JSON.stringify(toSnapshot(e.getState(), 1))));
    expect(back?.groups['grp-1']).toMatchObject({ name: 'Thesis', collapsed: true });
    expect(back?.tabs['tab-2'].groupId).toBe('grp-1');

    const v2 = { ...toSnapshot(e.getState(), 1), version: 2 } as Record<string, unknown>;
    delete v2.groups;
    delete v2.nextGroupSeq;
    for (const t of Object.values(v2.tabs as Record<string, { groupId?: string }>))
      delete t.groupId;
    expect(fromSnapshot(v2)?.groups).toEqual({});
  });
});

import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fromSnapshot, SNAPSHOT_VERSION } from '../../src/main/persistence/session';

/**
 * Upgrading from an older release must keep the user's open tabs.
 *
 * `session-v1.json` is a real file saved by the release before Workspaces
 * (commit db59f1d), captured during the Phase 8 upgrade test. Two tabs: one
 * with a Back step, one with a single page.
 */
const v1 = () => JSON.parse(readFileSync(join(__dirname, '../fixtures/session-v1.json'), 'utf8'));

describe('upgrading from an older release keeps open tabs', () => {
  it('a version-1 file from a real older release restores every tab and its Back history', () => {
    const s = fromSnapshot(v1());
    expect(s).not.toBeNull();
    const tabs = s!.tabOrder.map((id) => s!.tabs[id]);
    expect(tabs.map((t) => t.entries.map((e) => e.url))).toEqual([
      ['https://example.com/', 'https://www.iana.org/help/example-domains'],
      ['https://en.wikipedia.org/wiki/Web_browser'],
    ]);
    expect(tabs[0].currentIndex).toBe(1);
    expect(s!.activeTabId).toBe(v1().activeTabId);
    // Later formats' additions arrive empty: one workspace, no groups.
    expect(s!.workspaceOrder).toHaveLength(1);
    expect(tabs.every((t) => t.workspaceId === s!.workspaceOrder[0])).toBe(true);
    expect(s!.groups).toEqual({});
  });

  it('a version-2 file (workspaces, no groups) restores too', () => {
    const v2 = fromSnapshot(v1())!;
    const file: Record<string, unknown> = JSON.parse(JSON.stringify({ ...v2, version: 2 }));
    delete file.groups;
    delete file.nextGroupSeq;
    delete file.log;
    const s = fromSnapshot(file);
    expect(s).not.toBeNull();
    expect(Object.keys(s!.tabs)).toHaveLength(2);
  });

  it('the format is still version 3; a new version needs a step here and a fixture', () => {
    expect(SNAPSHOT_VERSION).toBe(3);
  });
});

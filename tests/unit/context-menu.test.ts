import { describe, expect, it } from 'vitest';
import {
  pageMenuItems,
  searchTextOf,
  tabMenuItems,
  type PageMenuInput,
} from '../../src/main/browser/context-menu';

const noEdit = {
  canUndo: false,
  canRedo: false,
  canCut: false,
  canCopy: false,
  canPaste: false,
  canSelectAll: false,
};
const click = (p: Partial<PageMenuInput> = {}): PageMenuInput => ({
  linkURL: '',
  srcURL: '',
  mediaType: 'none',
  selectionText: '',
  isEditable: false,
  editFlags: noEdit,
  canGoForward: false,
  ...p,
});
const actions = (p: Partial<PageMenuInput>) =>
  pageMenuItems(click(p)).map((i) => (i === 'separator' ? '-' : i.action));

describe('the page menu', () => {
  it('offers Back, Forward and Reload on plain page space', () => {
    expect(actions({})).toEqual(['back', 'forward', 'reload']);
    const forward = pageMenuItems(click()).find((i) => i !== 'separator' && i.action === 'forward');
    expect(forward).toMatchObject({ enabled: false });
    const ahead = pageMenuItems(click({ canGoForward: true }));
    expect(ahead.find((i) => i !== 'separator' && i.action === 'forward')).toMatchObject({
      enabled: true,
    });
  });

  it('offers link items for a web link, and only those', () => {
    expect(actions({ linkURL: 'https://a.com/x' })).toEqual(['open-link', 'copy-link']);
  });

  it('ignores links that are not web pages', () => {
    expect(actions({ linkURL: 'javascript:alert(1)' })).toEqual(['back', 'forward', 'reload']);
    expect(actions({ linkURL: 'mailto:a@b.c' })).toEqual(['back', 'forward', 'reload']);
  });

  it('offers image items for a web image, after link items when the image is a link', () => {
    expect(actions({ mediaType: 'image', srcURL: 'https://a.com/p.png' })).toEqual([
      'open-image',
      'copy-image-link',
    ]);
    expect(
      actions({
        linkURL: 'https://a.com',
        mediaType: 'image',
        srcURL: 'https://a.com/p.png',
      }),
    ).toEqual(['open-link', 'copy-link', '-', 'open-image', 'copy-image-link']);
    expect(actions({ mediaType: 'image', srcURL: 'data:image/png;base64,AAAA' })).toEqual([
      'back',
      'forward',
      'reload',
    ]);
  });

  it('offers copy and a web search for selected text, quoting it briefly', () => {
    const items = pageMenuItems(click({ selectionText: '  the quick brown fox jumps over it  ' }));
    expect(items.map((i) => (i === 'separator' ? '-' : i.action))).toEqual(['copy', 'search']);
    const search = items[1];
    expect(search !== 'separator' && search.label).toBe(
      'Search the Web for “the quick brown fox jump…”',
    );
  });

  it('offers editing in a text field, enabled as the page allows', () => {
    const items = pageMenuItems(
      click({
        isEditable: true,
        editFlags: { ...noEdit, canPaste: true, canSelectAll: true },
      }),
    );
    expect(items.map((i) => (i === 'separator' ? '-' : i.action))).toEqual([
      'undo',
      'redo',
      '-',
      'cut',
      'copy',
      'paste',
      'select-all',
    ]);
    const enabled = items.filter((i) => i !== 'separator' && i.enabled);
    expect(enabled.map((i) => i !== 'separator' && i.action)).toEqual(['paste', 'select-all']);
  });

  it('does not offer Copy twice for a selection inside a text field', () => {
    const a = actions({
      isEditable: true,
      selectionText: 'word',
      editFlags: { ...noEdit, canCopy: true },
    });
    expect(a.filter((x) => x === 'copy')).toHaveLength(1);
    expect(a).toContain('search');
  });

  it('searches for one line of at most 200 characters', () => {
    expect(searchTextOf('a\n\n b\tc')).toBe('a b c');
    expect(searchTextOf('x'.repeat(500))).toHaveLength(200);
    expect(searchTextOf('   ')).toBe('');
  });
});

describe('the tab menu', () => {
  const tabActions = (t: { hasPage: boolean; tabCount: number }) =>
    tabMenuItems(t).map((i) =>
      i === 'separator' ? '-' : `${i.action}${i.enabled ? '' : '(off)'}`,
    );

  it('offers page items only for a tab with a page', () => {
    expect(tabActions({ hasPage: true, tabCount: 3 })).toEqual([
      'reload',
      'duplicate',
      'copy-link',
      '-',
      'group-new',
      'group-by-site',
      '-',
      'close',
      'close-others',
    ]);
    expect(tabActions({ hasPage: false, tabCount: 3 })).toEqual([
      'group-new',
      'group-by-site',
      '-',
      'close',
      'close-others',
    ]);
  });

  it('offers Split View and the group choices that apply', () => {
    const a = tabMenuItems({
      hasPage: true,
      tabCount: 3,
      canSplit: true,
      grouped: true,
      otherGroups: [{ id: 'grp-2', name: '' }],
    });
    const labels = a.map((i) => (i === 'separator' ? '-' : i.label));
    expect(labels).toContain('Open in Split View');
    expect(labels).toContain('Add Tab to “Unnamed group”');
    expect(labels).toContain('Remove from Group');
    expect(tabActions({ hasPage: true, tabCount: 1 })).toContain('group-by-site(off)');
  });

  it('keeps the last tab open', () => {
    expect(tabActions({ hasPage: true, tabCount: 1 }).slice(-2)).toEqual([
      'close(off)',
      'close-others(off)',
    ]);
  });
});

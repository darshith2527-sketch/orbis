/**
 * What the right-click menu on a web page offers, decided from what was
 * clicked. Kept free of Electron so the choice of items can be tested; the
 * view manager turns the list into a native menu and carries out the choice.
 *
 * Only items that work are shown, as in other browsers: a link gets link
 * items, a selection gets copy and search, a text field gets editing. A click
 * on plain page space gets Back, Forward and Reload.
 */

export type PageMenuAction =
  | 'open-link'
  | 'copy-link'
  | 'open-image'
  | 'copy-image-link'
  | 'copy'
  | 'search'
  | 'undo'
  | 'redo'
  | 'cut'
  | 'paste'
  | 'select-all'
  | 'back'
  | 'forward'
  | 'reload';

export type MenuItemOf<A extends string> =
  | { action: A; label: string; enabled: boolean }
  | 'separator';
export type PageMenuItem = MenuItemOf<PageMenuAction>;

/** The parts of Electron's context-menu params the menu looks at. */
export interface PageMenuInput {
  linkURL: string;
  srcURL: string;
  mediaType: string;
  selectionText: string;
  isEditable: boolean;
  editFlags: {
    canUndo: boolean;
    canRedo: boolean;
    canCut: boolean;
    canCopy: boolean;
    canPaste: boolean;
    canSelectAll: boolean;
  };
  /** Whether the tab has a page ahead of it. Back always has somewhere to go. */
  canGoForward: boolean;
}

/** Longest selection quoted in the Search item's label. */
const QUOTE_MAX = 24;

export function isWebLink(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

/** The text a search for the selection uses: one line, trimmed, at most 200 characters. */
export function searchTextOf(selection: string): string {
  return selection.replace(/\s+/g, ' ').trim().slice(0, 200);
}

export function pageMenuItems(p: PageMenuInput): PageMenuItem[] {
  const groups: PageMenuItem[][] = [];
  const item = (action: PageMenuAction, label: string, enabled = true): PageMenuItem => ({
    action,
    label,
    enabled,
  });

  if (isWebLink(p.linkURL)) {
    groups.push([
      item('open-link', 'Open Link in New Tab'),
      item('copy-link', 'Copy Link Address'),
    ]);
  }

  if (p.mediaType === 'image' && isWebLink(p.srcURL)) {
    groups.push([
      item('open-image', 'Open Image in New Tab'),
      item('copy-image-link', 'Copy Image Address'),
    ]);
  }

  if (p.isEditable) {
    const f = p.editFlags;
    groups.push([item('undo', 'Undo', f.canUndo), item('redo', 'Redo', f.canRedo)]);
    groups.push([
      item('cut', 'Cut', f.canCut),
      item('copy', 'Copy', f.canCopy),
      item('paste', 'Paste', f.canPaste),
      item('select-all', 'Select All', f.canSelectAll),
    ]);
  }

  const search = searchTextOf(p.selectionText);
  if (search) {
    const quoted = search.length > QUOTE_MAX ? `${search.slice(0, QUOTE_MAX)}…` : search;
    const group: PageMenuItem[] = [];
    // An editable field already offers Copy in its editing group.
    if (!p.isEditable) group.push(item('copy', 'Copy'));
    group.push(item('search', `Search the Web for “${quoted}”`));
    groups.push(group);
  }

  // Page navigation only when nothing more specific was clicked, so a link or
  // a selection keeps a short menu.
  if (groups.length === 0) {
    groups.push([
      item('back', 'Back'),
      item('forward', 'Forward', p.canGoForward),
      item('reload', 'Reload'),
    ]);
  }

  return groups.flatMap((g, i) => (i === 0 ? g : ['separator' as const, ...g]));
}

export type TabMenuAction =
  | 'reload'
  | 'duplicate'
  | 'copy-link'
  | 'split'
  | 'close'
  | 'close-others'
  | 'group-new'
  | 'group-remove'
  | 'group-by-site'
  | `group:${string}`
  | `move:${string}`;

/** The right-click menu on a tab in the tab strip. */
export function tabMenuItems(t: {
  hasPage: boolean;
  /** Tabs in this tab's workspace. */
  tabCount: number;
  /** Workspaces the tab could move to: every one except its own. */
  otherWorkspaces?: { id: string; name: string }[];
  /** Whether the tab is in a group. */
  grouped?: boolean;
  /** Groups in the tab's workspace it could join: every one except its own. */
  otherGroups?: { id: string; name: string }[];
  /** Whether the tab can be shown beside the active tab in Split View. */
  canSplit?: boolean;
}): MenuItemOf<TabMenuAction>[] {
  const items: MenuItemOf<TabMenuAction>[] = [];
  if (t.hasPage) {
    items.push({ action: 'reload', label: 'Reload', enabled: true });
    items.push({ action: 'duplicate', label: 'Duplicate', enabled: true });
    items.push({ action: 'copy-link', label: 'Copy Link', enabled: true });
    if (t.canSplit) items.push({ action: 'split', label: 'Open in Split View', enabled: true });
    items.push('separator');
  }
  items.push({ action: 'group-new', label: 'Add Tab to New Group', enabled: true });
  for (const g of t.otherGroups ?? []) {
    items.push({
      action: `group:${g.id}`,
      label: `Add Tab to “${g.name || 'Unnamed group'}”`,
      enabled: true,
    });
  }
  if (t.grouped) items.push({ action: 'group-remove', label: 'Remove from Group', enabled: true });
  items.push({ action: 'group-by-site', label: 'Group Tabs by Site', enabled: t.tabCount > 1 });
  items.push('separator');
  // The last tab stays open, as the close button on it does.
  items.push({ action: 'close', label: 'Close Tab', enabled: t.tabCount > 1 });
  items.push({
    action: 'close-others',
    label: 'Close Other Tabs',
    enabled: t.tabCount > 1,
  });
  // A workspace keeps at least one tab, so its last tab can't be moved out.
  const others = t.otherWorkspaces ?? [];
  if (others.length > 0) {
    items.push('separator');
    for (const ws of others) {
      items.push({ action: `move:${ws.id}`, label: `Move to ${ws.name}`, enabled: t.tabCount > 1 });
    }
  }
  return items;
}

export type GroupMenuAction =
  | 'rename'
  | 'new-tab'
  | 'toggle'
  | 'ungroup'
  | 'close-group'
  | `color:${string}`;

const COLOR_LABEL: Record<string, string> = {
  violet: 'Violet',
  blue: 'Blue',
  green: 'Green',
  amber: 'Amber',
  rose: 'Rose',
};

/** The right-click menu on a tab group's label. */
export function groupMenuItems(g: {
  collapsed: boolean;
  color: string;
  colors: readonly string[];
  /** Closing the group would close the workspace's last tab. */
  holdsAllTabs: boolean;
}): MenuItemOf<GroupMenuAction>[] {
  return [
    { action: 'new-tab', label: 'New Tab in Group', enabled: true },
    { action: 'rename', label: 'Rename Group…', enabled: true },
    { action: 'toggle', label: g.collapsed ? 'Expand Group' : 'Collapse Group', enabled: true },
    'separator',
    ...g.colors.map((c) => ({
      action: `color:${c}` as const,
      label: `${c === g.color ? '✓ ' : '   '}${COLOR_LABEL[c] ?? c}`,
      enabled: c !== g.color,
    })),
    'separator',
    { action: 'ungroup', label: 'Ungroup', enabled: true },
    { action: 'close-group', label: 'Close Group', enabled: !g.holdsAllTabs },
  ];
}

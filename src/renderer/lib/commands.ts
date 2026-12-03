import type { Bookmark, BrowserState, HistoryEntry } from '../../shared/types';
import { resolveOmniboxInput } from '../../shared/omnibox';
import { DESTINATION_TITLES, type Destination } from './destinations';

/**
 * The Command Center's search: one ranked list over open tabs, bookmarks,
 * history, ORBIS pages and browser actions.
 *
 * Pure: it takes everything it searches as arguments and returns plain data,
 * including what each result does when chosen (`effect`). App carries the
 * effect out. That keeps ranking testable without Electron or React.
 */

export type CommandKind = 'go' | 'tab' | 'bookmark' | 'history' | 'page' | 'action';

export type ActionName =
  | 'new-tab'
  | 'reload'
  | 'back'
  | 'forward'
  | 'toggle-bookmark'
  | 'close-tab'
  | 'duplicate-tab'
  | 'toggle-sidebar'
  | 'toggle-inspector'
  | 'group-tab'
  | 'group-by-site'
  | 'toggle-split'
  | 'toggle-focus'
  | 'save-snapshot'
  | 'toggle-assistant';

export type CommandEffect =
  | { type: 'navigate'; url: string }
  | { type: 'switch-tab'; tabId: string }
  | { type: 'destination'; destination: Exclude<Destination, 'web'> }
  | { type: 'action'; action: ActionName };

export interface Command {
  id: string;
  kind: CommandKind;
  title: string;
  /** A URL, a domain, or a short description. */
  subtitle: string;
  /** Keyboard shortcut shown at the right, if the command has one. */
  shortcut?: string;
  effect: CommandEffect;
}

/** Facts about the current moment that decide which actions make sense. */
export interface CommandContext {
  canBack: boolean;
  canForward: boolean;
  /** The web page on screen: there is something to reload, close or bookmark. */
  hasPage: boolean;
  bookmarked: boolean;
  sidebarCollapsed: boolean;
  inspectorOpen: boolean;
  /** Split View is showing two tabs. */
  splitOpen?: boolean;
  /** Another tab with a page could go beside this one. */
  canSplit?: boolean;
  focusOn?: boolean;
  assistantOpen?: boolean;
}

export interface CommandSources {
  state: BrowserState;
  bookmarks: Bookmark[];
  /** Every recorded visit, newest first. */
  visits: HistoryEntry[];
  context: CommandContext;
}

/** Most results shown at once. */
export const RESULT_LIMIT = 40;
/** With no query: how many recent history entries to suggest. */
const RECENT_LIMIT = 5;

/** Ties between equally good matches go to what the user is most likely after. */
const KIND_BOOST: Record<CommandKind, number> = {
  go: 0,
  tab: 15,
  bookmark: 12,
  page: 10,
  action: 10,
  history: 0,
};

export function buildCommands({ state, bookmarks, visits, context }: CommandSources): Command[] {
  const commands: Command[] = [];

  for (const id of state.tabOrder) {
    const tab = state.tabs[id];
    if (!tab) continue;
    const entry = tab.currentIndex >= 0 ? tab.entries[tab.currentIndex] : null;
    commands.push({
      id: `tab:${id}`,
      kind: 'tab',
      title: entry?.title || tab.title || 'New Tab',
      subtitle: entry?.url ?? 'New tab',
      effect: { type: 'switch-tab', tabId: id },
    });
  }

  for (const b of bookmarks) {
    commands.push({
      id: `bookmark:${b.id}`,
      kind: 'bookmark',
      title: b.title,
      subtitle: b.url,
      effect: { type: 'navigate', url: b.url },
    });
  }

  // One result per address, the newest visit's title.
  const seen = new Set<string>();
  for (const v of visits) {
    if (seen.has(v.url)) continue;
    seen.add(v.url);
    commands.push({
      id: `history:${v.url}`,
      kind: 'history',
      title: v.title || v.url,
      subtitle: v.url,
      effect: { type: 'navigate', url: v.url },
    });
  }

  for (const [d, title] of Object.entries(DESTINATION_TITLES) as [
    Exclude<Destination, 'web'>,
    string,
  ][]) {
    commands.push({
      id: `page:${d}`,
      kind: 'page',
      title: d === 'start' ? 'Home' : title,
      subtitle: 'ORBIS page',
      effect: { type: 'destination', destination: d },
    });
  }

  const action = (name: ActionName, title: string, subtitle: string, shortcut?: string) =>
    commands.push({
      id: `action:${name}`,
      kind: 'action',
      title,
      subtitle,
      shortcut,
      effect: { type: 'action', action: name },
    });
  action('new-tab', 'New tab', 'Open a new tab', '⌘T');
  if (context.canBack) action('back', 'Back', 'Go to the previous page', '⌘[');
  if (context.canForward) action('forward', 'Forward', 'Go to the next page', '⌘]');
  if (context.hasPage) {
    action('reload', 'Reload page', 'Load this page again', '⌘R');
    action(
      'toggle-bookmark',
      context.bookmarked ? 'Remove bookmark' : 'Bookmark this page',
      context.bookmarked ? 'Remove this page from Bookmarks' : 'Save this page to Bookmarks',
      '⌘D',
    );
    action('duplicate-tab', 'Duplicate tab', 'Open a copy of this tab, with its history');
  }
  if (state.activeTabId) action('close-tab', 'Close tab', 'Close the current tab', '⌘W');
  if (state.activeTabId)
    action('group-tab', 'Add tab to new group', 'Start a tab group with this tab');
  action('group-by-site', 'Group tabs by site', 'Put tabs from the same site into named groups');
  if (context.splitOpen) action('toggle-split', 'Close Split View', 'Show one page again');
  else if (context.canSplit)
    action('toggle-split', 'Split View', 'Show another tab beside this one');
  action(
    'toggle-focus',
    context.focusOn ? 'End Focus Mode' : 'Start Focus Mode',
    context.focusOn ? 'Bring the tabs and sidebar back' : 'Hide distractions while you work',
    '⌘⇧F',
  );
  action('save-snapshot', 'Save session snapshot', 'Keep this set of tabs in the Time Machine');
  action(
    'toggle-assistant',
    context.assistantOpen ? 'Close Research Assistant' : 'Research Assistant',
    'Summarise or ask about this page',
  );
  action(
    'toggle-sidebar',
    context.sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar',
    'Show or hide the sidebar labels',
  );
  action(
    'toggle-inspector',
    context.inspectorOpen ? 'Hide engine inspector' : 'Show engine inspector',
    'The engine panel on the right',
  );

  return commands;
}

/**
 * How well `query` matches a command: 0 for no match. Every word of the query
 * must appear in the title or address; matches at the start of the title, a
 * word or the host count for more than matches in the middle.
 */
export function scoreCommand(command: Command, query: string): number {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 0;
  const title = command.title.toLowerCase();
  const address = stripScheme(command.subtitle.toLowerCase());
  let total = 0;
  for (const w of words) {
    const s = Math.max(fieldScore(title, w), fieldScore(address, w) - 10);
    if (s === 0) return 0;
    total += s;
  }
  return total / words.length + KIND_BOOST[command.kind];
}

function fieldScore(text: string, word: string): number {
  if (text.startsWith(word)) return 100;
  const i = text.indexOf(word);
  if (i < 0) return 0;
  // The start of a word, or of a domain part.
  if (/[\s./\-_:]/.test(text[i - 1])) return 70;
  return 30;
}

function stripScheme(url: string): string {
  return url.replace(/^https?:\/\/(www\.)?/, '');
}

/**
 * The list the Command Center shows for a query.
 *
 * With no query: open tabs, a few recent pages, ORBIS pages, then actions.
 * With one: matches by score, plus a result that opens the query itself as an
 * address or a web search. That result leads unless something else matches the
 * start of its title.
 */
export function searchCommands(sources: CommandSources, query: string): Command[] {
  const all = buildCommands(sources);
  const q = query.trim();

  if (!q) {
    const openUrls = new Set(all.filter((c) => c.kind === 'tab').map((c) => c.subtitle));
    // Recent pages that are not already open as tabs.
    const recent = all
      .filter((c) => c.kind === 'history' && !openUrls.has(c.subtitle))
      .slice(0, RECENT_LIMIT);
    const rest = all.filter((c) => c.kind !== 'history' && c.kind !== 'bookmark');
    const order: CommandKind[] = ['tab', 'history', 'page', 'action'];
    return [...rest, ...recent]
      .sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind))
      .slice(0, RESULT_LIMIT);
  }

  const openUrls = new Set(all.filter((c) => c.kind === 'tab').map((c) => c.subtitle));
  const bookmarkedUrls = new Set(all.filter((c) => c.kind === 'bookmark').map((c) => c.subtitle));

  const ranked = all
    // An open tab or a bookmark already stands for that address.
    .filter(
      (c) => c.kind !== 'history' || (!openUrls.has(c.subtitle) && !bookmarkedUrls.has(c.subtitle)),
    )
    .map((c) => ({ c, s: scoreCommand(c, q) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s)
    .map((x) => x.c);

  const go = goCommand(q);
  if (!go) return ranked.slice(0, RESULT_LIMIT);
  const strong =
    ranked.length > 0 && scoreCommand(ranked[0], q) >= 100 + KIND_BOOST[ranked[0].kind];
  const list = strong ? [ranked[0], go, ...ranked.slice(1)] : [go, ...ranked];
  return list.slice(0, RESULT_LIMIT);
}

/** Open the query itself: as an address when it is one, otherwise as a web search. */
export function goCommand(query: string): Command | null {
  const resolved = resolveOmniboxInput(query);
  if (!resolved) return null;
  return {
    id: 'go',
    kind: 'go',
    title:
      resolved.kind === 'url' ? `Open ${resolved.url}` : `Search the web for “${query.trim()}”`,
    subtitle: resolved.kind === 'url' ? 'Address' : 'Web search',
    effect: { type: 'navigate', url: query.trim() },
  };
}

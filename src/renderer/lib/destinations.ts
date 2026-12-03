/**
 * The internal destinations ORBIS can show in place of a webpage.
 *
 * `web` is not a page — it means the Chromium view is on screen. Every other
 * value suppresses the native view and renders an ORBIS page instead.
 */
export type Destination =
  | 'web'
  | 'start'
  | 'history'
  | 'bookmarks'
  | 'visual-history'
  | 'tab-map'
  | 'insights'
  | 'time-machine'
  | 'settings';

export const DESTINATION_TITLES: Record<Exclude<Destination, 'web'>, string> = {
  start: 'Start',
  history: 'History',
  bookmarks: 'Bookmarks',
  'visual-history': 'Visual History Map',
  'tab-map': 'Tab Relationship Map',
  insights: 'Browsing Insights',
  'time-machine': 'Session Time Machine',
  settings: 'Settings',
};

export function isInternal(d: Destination): d is Exclude<Destination, 'web'> {
  return d !== 'web';
}

/** Just the parts of a tab the Start-page steps look at. */
interface TabPosition {
  currentIndex: number;
  openerTabId?: string;
}

/**
 * Back from a tab's first page returns to the Start page it was opened from.
 *
 * The Start page is drawn by the interface, not an entry in the engine's
 * history, so the engine alone would call this tab's first page the start of its
 * history and Back would do nothing. A tab opened from another tab that is
 * still open goes back to that tab instead (see canBackToOpener).
 */
export function canBackToStart(
  tab: TabPosition | null,
  destination: Destination,
  openTabs: Record<string, unknown>,
): boolean {
  return (
    destination === 'web' &&
    !!tab &&
    tab.currentIndex === 0 &&
    !(tab.openerTabId && tab.openerTabId in openTabs)
  );
}

/**
 * Back from the first page of a tab a link opened closes it and returns to the
 * tab that opened it, as Safari does: the link opened elsewhere, and Back
 * undoes that. Only while the opener is still open; otherwise there is nothing
 * to return to and Back goes to the Start page.
 */
export function canBackToOpener(
  tab: TabPosition | null,
  destination: Destination,
  openTabs: Record<string, unknown>,
): boolean {
  return (
    destination === 'web' &&
    !!tab &&
    tab.currentIndex === 0 &&
    !!tab.openerTabId &&
    tab.openerTabId in openTabs
  );
}

/** Forward from the Start page returns to the page Back left, if the tab has one. */
export function canForwardFromStart(tab: TabPosition | null, destination: Destination): boolean {
  return destination === 'start' && !!tab && tab.currentIndex === 0;
}

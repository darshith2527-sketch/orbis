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
  | 'settings';

export const DESTINATION_TITLES: Record<Exclude<Destination, 'web'>, string> = {
  start: 'Start',
  history: 'History',
  bookmarks: 'Bookmarks',
  'visual-history': 'Visual History Map',
  'tab-map': 'Tab Relationship Map',
  insights: 'Browsing Insights',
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
 * history and Back would do nothing. A tab opened by a link (it has an opener)
 * never showed the Start page, so Back stays off there, as in other browsers.
 */
export function canBackToStart(tab: TabPosition | null, destination: Destination): boolean {
  return destination === 'web' && !!tab && tab.currentIndex === 0 && !tab.openerTabId;
}

/** Forward from the Start page returns to the page Back left, if the tab has one. */
export function canForwardFromStart(tab: TabPosition | null, destination: Destination): boolean {
  return destination === 'start' && !!tab && tab.currentIndex === 0;
}

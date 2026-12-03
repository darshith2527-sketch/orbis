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
  | 'visual-history'
  | 'tab-map'
  | 'insights'
  | 'settings';

export const DESTINATION_TITLES: Record<Exclude<Destination, 'web'>, string> = {
  start: 'Start',
  history: 'History',
  'visual-history': 'Visual History Map',
  'tab-map': 'Tab Relationship Map',
  insights: 'Browsing Insights',
  settings: 'Settings',
};

export function isInternal(d: Destination): d is Exclude<Destination, 'web'> {
  return d !== 'web';
}

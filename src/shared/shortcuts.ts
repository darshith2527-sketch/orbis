/**
 * Keyboard shortcuts ORBIS handles itself, even while a web page has focus.
 *
 * A web page runs in its own view, so key presses inside it never reach the
 * ORBIS interface. The main process watches each page's input, and when one of
 * these keys arrives with Cmd (macOS) or Ctrl (elsewhere), keeps it from the
 * page and hands it to the interface instead.
 */

export const SHORTCUT_KEYS = [
  't',
  'w',
  'r',
  'l',
  'd',
  'k',
  '[',
  ']',
  // Cmd/Ctrl+1..8 open that tab, 9 the last one.
  '1',
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
  // Ctrl+Tab and Ctrl+Shift+Tab, on every platform as in other browsers.
  'next-tab',
  'prev-tab',
  // Cmd/Ctrl+Shift+F: start or end Focus Mode.
  'focus',
] as const;
export type ShortcutKey = (typeof SHORTCUT_KEYS)[number];

/** The parts of Electron's before-input-event `input` this needs. */
export interface KeyInput {
  type: string;
  key: string;
  meta: boolean;
  control: boolean;
  alt: boolean;
  shift: boolean;
}

/** The shortcut a key press stands for, or null to let the page have it. */
export function shortcutFor(input: KeyInput, isMac: boolean): ShortcutKey | null {
  if (input.type !== 'keyDown' || input.alt) return null;
  if (input.key === 'Tab' && input.control && !input.meta) {
    return input.shift ? 'prev-tab' : 'next-tab';
  }
  const mod = isMac ? input.meta && !input.control : input.control && !input.meta;
  if (!mod) return null;
  const key = input.key.toLowerCase();
  if (input.shift) return key === 'f' ? 'focus' : null;
  if (key === 'next-tab' || key === 'prev-tab' || key === 'focus') return null; // names, not keys
  return (SHORTCUT_KEYS as readonly string[]).includes(key) ? (key as ShortcutKey) : null;
}

export function isShortcutKey(v: unknown): v is ShortcutKey {
  return typeof v === 'string' && (SHORTCUT_KEYS as readonly string[]).includes(v);
}

/**
 * The key press the interface replays for a shortcut taken from a web page, so
 * its own keyboard handling treats it like one pressed in the interface.
 */
export function replayFor(key: ShortcutKey): KeyboardEventInit {
  if (key === 'next-tab') return { key: 'Tab', ctrlKey: true };
  if (key === 'prev-tab') return { key: 'Tab', ctrlKey: true, shiftKey: true };
  if (key === 'focus') return { key: 'F', metaKey: true, ctrlKey: true, shiftKey: true };
  return { key, metaKey: true, ctrlKey: true };
}

/** Shortcuts that type into the interface, so it needs keyboard focus. */
export const FOCUSING_SHORTCUTS: readonly ShortcutKey[] = ['l', 'k', 't'];

/**
 * Keyboard shortcuts ORBIS handles itself, even while a web page has focus.
 *
 * A web page runs in its own view, so key presses inside it never reach the
 * ORBIS interface. The main process watches each page's input, and when one of
 * these keys arrives with Cmd (macOS) or Ctrl (elsewhere), keeps it from the
 * page and hands it to the interface instead.
 */

export const SHORTCUT_KEYS = ['t', 'w', 'r', 'l', 'd', 'k', '[', ']'] as const;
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
  if (input.type !== 'keyDown' || input.alt || input.shift) return null;
  const mod = isMac ? input.meta && !input.control : input.control && !input.meta;
  if (!mod) return null;
  const key = input.key.toLowerCase();
  return (SHORTCUT_KEYS as readonly string[]).includes(key) ? (key as ShortcutKey) : null;
}

export function isShortcutKey(v: unknown): v is ShortcutKey {
  return typeof v === 'string' && (SHORTCUT_KEYS as readonly string[]).includes(v);
}

/** Shortcuts that type into the interface, so it needs keyboard focus. */
export const FOCUSING_SHORTCUTS: readonly ShortcutKey[] = ['l', 'k', 't'];

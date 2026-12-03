import { describe, expect, it } from 'vitest';
import { isShortcutKey, replayFor, shortcutFor, type KeyInput } from '../../src/shared/shortcuts';

const key = (k: string, over: Partial<KeyInput> = {}): KeyInput => ({
  type: 'keyDown',
  key: k,
  meta: false,
  control: false,
  alt: false,
  shift: false,
  ...over,
});

describe('shortcuts taken from web pages', () => {
  it('takes Cmd shortcuts on macOS and Ctrl elsewhere', () => {
    expect(shortcutFor(key('k', { meta: true }), true)).toBe('k');
    expect(shortcutFor(key('k', { control: true }), false)).toBe('k');
    expect(shortcutFor(key('k', { control: true }), true)).toBeNull();
    expect(shortcutFor(key('k', { meta: true }), false)).toBeNull();
  });

  it('accepts upper-case keys (Caps Lock)', () => {
    expect(shortcutFor(key('D', { meta: true }), true)).toBe('d');
  });

  it('leaves every other key press to the page', () => {
    expect(shortcutFor(key('k'), true)).toBeNull();
    expect(shortcutFor(key('c', { meta: true }), true)).toBeNull(); // copy
    expect(shortcutFor(key('v', { meta: true }), true)).toBeNull(); // paste
    expect(shortcutFor(key('t', { meta: true, shift: true }), true)).toBeNull();
    expect(shortcutFor(key('t', { meta: true, alt: true }), true)).toBeNull();
    expect(shortcutFor(key('t', { meta: true, type: 'keyUp' }), true)).toBeNull();
  });

  it('takes Cmd/Ctrl+1..9 for tabs', () => {
    expect(shortcutFor(key('1', { meta: true }), true)).toBe('1');
    expect(shortcutFor(key('9', { control: true }), false)).toBe('9');
    expect(shortcutFor(key('0', { meta: true }), true)).toBeNull();
  });

  it('takes Ctrl+Tab and Ctrl+Shift+Tab on every platform', () => {
    for (const mac of [true, false]) {
      expect(shortcutFor(key('Tab', { control: true }), mac)).toBe('next-tab');
      expect(shortcutFor(key('Tab', { control: true, shift: true }), mac)).toBe('prev-tab');
      expect(shortcutFor(key('Tab'), mac)).toBeNull(); // plain Tab moves focus in the page
      expect(shortcutFor(key('Tab', { shift: true }), mac)).toBeNull();
    }
  });

  it('never mistakes a typed word for a tab shortcut', () => {
    expect(shortcutFor(key('next-tab', { meta: true }), true)).toBeNull();
  });

  it('replays tab cycling as Ctrl+Tab', () => {
    expect(replayFor('next-tab')).toEqual({ key: 'Tab', ctrlKey: true });
    expect(replayFor('prev-tab')).toEqual({ key: 'Tab', ctrlKey: true, shiftKey: true });
    expect(replayFor('k')).toEqual({ key: 'k', metaKey: true, ctrlKey: true });
  });

  it('validates keys crossing IPC', () => {
    expect(isShortcutKey('[')).toBe(true);
    expect(isShortcutKey('x')).toBe(false);
    expect(isShortcutKey(1)).toBe(false);
  });
});

describe('Focus Mode shortcut', () => {
  const press = (
    key: string,
    mods: Partial<{ meta: boolean; control: boolean; shift: boolean }>,
  ) => ({
    type: 'keyDown',
    key,
    meta: false,
    control: false,
    alt: false,
    shift: false,
    ...mods,
  });
  it('is Cmd+Shift+F on macOS and Ctrl+Shift+F elsewhere', () => {
    expect(shortcutFor(press('F', { meta: true, shift: true }), true)).toBe('focus');
    expect(shortcutFor(press('F', { control: true, shift: true }), false)).toBe('focus');
    expect(shortcutFor(press('f', { control: true }), false)).toBeNull();
    expect(shortcutFor(press('focus', { control: true }), false)).toBeNull();
  });
});

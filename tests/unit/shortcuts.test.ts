import { describe, expect, it } from 'vitest';
import { isShortcutKey, shortcutFor, type KeyInput } from '../../src/shared/shortcuts';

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

  it('validates keys crossing IPC', () => {
    expect(isShortcutKey('[')).toBe(true);
    expect(isShortcutKey('x')).toBe(false);
    expect(isShortcutKey(1)).toBe(false);
  });
});

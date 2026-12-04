import { describe, expect, it } from 'vitest';
import type { MenuItemConstructorOptions } from 'electron';
import { appMenuTemplate } from '../../src/main/app-menu';

const roles = (items: MenuItemConstructorOptions[]): string[] =>
  items.flatMap((i) => [
    ...(i.role ? [String(i.role)] : []),
    ...(Array.isArray(i.submenu) ? roles(i.submenu) : []),
  ]);

describe('the application menu', () => {
  it('leaves developer tools and interface reload out of the installed app', () => {
    for (const isMac of [true, false]) {
      const r = roles(appMenuTemplate({ isMac, isDev: false }));
      expect(r).not.toContain('toggleDevTools');
      expect(r).not.toContain('reload');
      expect(r).not.toContain('forceReload');
    }
  });

  it('offers them while developing', () => {
    const r = roles(appMenuTemplate({ isMac: true, isDev: true }));
    expect(r).toEqual(expect.arrayContaining(['toggleDevTools', 'reload', 'forceReload']));
  });

  it('keeps the Edit menu, so copy and paste work in text fields', () => {
    expect(roles(appMenuTemplate({ isMac: true, isDev: false }))).toContain('editMenu');
    expect(roles(appMenuTemplate({ isMac: false, isDev: false }))).toContain('editMenu');
  });

  it('has no File menu, whose Close Window would take the close-tab shortcut', () => {
    const r = roles(appMenuTemplate({ isMac: true, isDev: false }));
    expect(r).not.toContain('fileMenu');
    expect(r).not.toContain('close');
  });

  it('has the app menu (About, Hide, Quit) only on macOS', () => {
    expect(roles(appMenuTemplate({ isMac: true, isDev: false }))).toContain('appMenu');
    expect(roles(appMenuTemplate({ isMac: false, isDev: false }))).not.toContain('appMenu');
  });
});

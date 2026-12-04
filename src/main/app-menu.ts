import type { MenuItemConstructorOptions } from 'electron';

/**
 * The application menu.
 *
 * Without one, Electron installs its default menu, whose View menu offers
 * Reload (which reloads the ORBIS interface itself, not the page) and the
 * developer tools. Those are development aids, so the installed app leaves
 * them out.
 *
 * There is no File menu either: its Close Window item would take Cmd+W, which
 * ORBIS uses to close a tab. Every ORBIS shortcut (new tab, close tab, reload
 * page, Back, Forward, ...) is handled by the interface itself.
 *
 * Kept: the Edit menu, which is what makes copy, paste, undo and select-all
 * work in text fields on macOS, plus the standard app and window menus.
 *
 * Pure (a template, not a Menu), so it is unit-tested without Electron.
 */
export function appMenuTemplate(opts: {
  isMac: boolean;
  isDev: boolean;
  /** Help menu actions: each opens a page in the user's own browser. */
  help?: { reportProblem: () => void; suggestFeature: () => void; website: () => void };
}): MenuItemConstructorOptions[] {
  const view: MenuItemConstructorOptions[] = [{ role: 'togglefullscreen' }];
  if (opts.isDev) {
    view.push(
      { type: 'separator' },
      { role: 'reload', label: 'Reload Interface' },
      { role: 'forceReload', label: 'Force Reload Interface' },
      { role: 'toggleDevTools' },
    );
  }
  return [
    ...(opts.isMac ? [{ role: 'appMenu' } as MenuItemConstructorOptions] : []),
    { role: 'editMenu' },
    { label: 'View', submenu: view },
    { role: 'windowMenu' },
    ...(opts.help
      ? [
          {
            role: 'help',
            submenu: [
              { label: 'Report a Problem…', click: opts.help.reportProblem },
              { label: 'Suggest a Feature…', click: opts.help.suggestFeature },
              { type: 'separator' },
              { label: 'ORBIS Website', click: opts.help.website },
            ],
          } as MenuItemConstructorOptions,
        ]
      : []),
  ];
}

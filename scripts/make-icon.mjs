// Renders build/icon.svg to build/icon.png (1024²) with Electron, then builds
// build/icon.icns with the macOS tools sips and iconutil.
// Run: npx electron scripts/make-icon.mjs
import { app, BrowserWindow } from 'electron';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const build = join(root, 'build');
const svg = readFileSync(join(build, 'icon.svg'), 'utf8');

app.disableHardwareAcceleration();
app.whenReady().then(async () => {
  const win = new BrowserWindow({
    width: 1024,
    height: 1024,
    show: false,
    transparent: true,
    frame: false,
    webPreferences: { offscreen: true },
  });
  const html = `<html><body style="margin:0;background:transparent">${svg}</body></html>`;
  await win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
  await new Promise((r) => setTimeout(r, 300));
  const image = await win.webContents.capturePage({ x: 0, y: 0, width: 1024, height: 1024 });
  const png = join(build, 'icon.png');
  writeFileSync(png, image.resize({ width: 1024, height: 1024 }).toPNG());
  if (process.env.ICON_PREVIEW)
    writeFileSync(process.env.ICON_PREVIEW, image.resize({ width: 512, height: 512 }).toPNG());

  if (process.platform === 'darwin') {
    const set = join(build, 'icon.iconset');
    rmSync(set, { recursive: true, force: true });
    mkdirSync(set);
    for (const size of [16, 32, 128, 256, 512]) {
      for (const [scale, suffix] of [
        [1, ''],
        [2, '@2x'],
      ]) {
        const px = String(size * scale);
        const out = join(set, `icon_${size}x${size}${suffix}.png`);
        execFileSync('sips', ['-z', px, px, png, '--out', out], { stdio: 'ignore' });
      }
    }
    execFileSync('iconutil', ['-c', 'icns', set, '-o', join(build, 'icon.icns')]);
    rmSync(set, { recursive: true, force: true });
  }
  console.log('icon written to build/');
  app.quit();
});

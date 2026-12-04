import { describe, expect, it } from 'vitest';
import { mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isSafeExternalUrl, isTrustedSender } from '../../src/main/ipc-guard';
import {
  quarantine,
  removeQuarantined,
  writePrivateFile,
} from '../../src/main/persistence/private-file';

const RENDERER = pathToFileURL(
  '/Applications/ORBIS.app/Contents/Resources/out/renderer/index.html',
).href;

describe('only the ORBIS interface may call IPC', () => {
  it('trusts the bundled interface document, with or without a fragment', () => {
    expect(isTrustedSender(RENDERER, RENDERER)).toBe(true);
    expect(isTrustedSender(`${RENDERER}#/history`, RENDERER)).toBe(true);
  });

  it('refuses websites, other local files and nonsense', () => {
    for (const url of [
      'https://evil.example/',
      'http://localhost:5173/',
      'file:///Users/someone/Downloads/index.html',
      'file:///Applications/ORBIS.app/Contents/Resources/out/renderer/other.html',
      'data:text/html,hi',
      'about:blank',
      '',
      'not a url',
      undefined,
    ])
      expect(isTrustedSender(url, RENDERER), String(url)).toBe(false);
  });

  it('trusts the dev server only when one is given, and only its origin', () => {
    expect(isTrustedSender('http://localhost:5173/', RENDERER)).toBe(false);
    expect(isTrustedSender('http://localhost:5173/#x', RENDERER, 'http://localhost:5173')).toBe(
      true,
    );
    expect(isTrustedSender('http://localhost:5174/', RENDERER, 'http://localhost:5173')).toBe(
      false,
    );
    expect(isTrustedSender('https://evil.example/', RENDERER, 'not a url')).toBe(false);
  });
});

describe('every IPC channel goes through the guard', () => {
  it('registers handlers only inside handle(), which checks the sender', () => {
    const main = readFileSync(join(__dirname, '../../src/main/index.ts'), 'utf8');
    // The one ipcMain.handle is the guard itself; any other would skip it.
    expect(main.match(/ipcMain\.handle\(/g)).toHaveLength(1);
    expect(main).not.toMatch(/ipcMain\.on\(/);
  });
});

describe('only web addresses open in the system browser', () => {
  it('allows http and https, refuses every other scheme', () => {
    expect(isSafeExternalUrl('https://github.com')).toBe(true);
    expect(isSafeExternalUrl('http://example.com')).toBe(true);
    for (const url of [
      'file:///etc/passwd',
      'smb://server/share',
      'javascript:alert(1)',
      'x-apple.systempreferences:',
      'not a url',
    ])
      expect(isSafeExternalUrl(url), url).toBe(false);
  });
});

describe('stored files are private to the user', () => {
  const dir = () => mkdtempSync(join(tmpdir(), 'orbis-sec-'));

  // Unix permission bits. Windows has none (Node reports 0o666 for any file
  // there); a Windows profile folder is private to its user by its own access
  // rules, so on Windows the check is that the file is written and readable.
  const posix = process.platform !== 'win32';

  it('writes the file 0600 and creates its folder 0700', () => {
    const file = join(dir(), 'nested', 'history.json');
    writePrivateFile(file, '{}');
    expect(readFileSync(file, 'utf8')).toBe('{}');
    if (!posix) return;
    expect(statSync(file).mode & 0o777).toBe(0o600);
    expect(statSync(join(file, '..')).mode & 0o777).toBe(0o700);
  });

  it('tightens a temp file an older version left readable', () => {
    const d = dir();
    const file = join(d, 'session.json');
    writeFileSync(`${file}.tmp`, 'old', { mode: 0o644 });
    writePrivateFile(file, '{}');
    expect(readFileSync(file, 'utf8')).toBe('{}');
    if (!posix) return;
    expect(statSync(file).mode & 0o777).toBe(0o600);
  });

  it('clearing removes the damaged copies kept aside, and nothing else', () => {
    const d = dir();
    const file = join(d, 'history.json');
    writePrivateFile(file, 'broken');
    quarantine(file, 1);
    writePrivateFile(file, 'broken again');
    quarantine(file, 2);
    writePrivateFile(join(d, 'bookmarks.json'), '{}');
    quarantine(join(d, 'bookmarks.json'), 3);
    removeQuarantined(file);
    expect(readdirSync(d).sort()).toEqual(['bookmarks.json.corrupt-3']);
  });
});

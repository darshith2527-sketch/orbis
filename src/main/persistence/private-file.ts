import { chmodSync, mkdirSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

/**
 * ORBIS's own files (history, open tabs, bookmarks, site permissions) hold
 * where the user has been. They are written so that only the user's own
 * account can read them: the file 0600, its folder 0700. Other accounts on
 * the same Mac cannot read them. (Anything running as the user still can, as
 * with every browser's history; see PRIVACY.md.)
 *
 * The write is atomic: a temporary file, then a rename, so a crash mid-write
 * never leaves a half-written file.
 */
export function writePrivateFile(file: string, body: string): void {
  const dir = dirname(file);
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const tmp = `${file}.tmp`;
  writeFileSync(tmp, body, { mode: 0o600 });
  // `mode` applies only when the file is created; a temp file left by an
  // older version keeps its old mode, so set it explicitly.
  chmodSync(tmp, 0o600);
  renameSync(tmp, file);
}

/**
 * Move an unreadable file aside rather than lose it silently.
 * The copy is named `<file>.corrupt-<time>`.
 */
export function quarantine(file: string, now: number): void {
  try {
    renameSync(file, `${file}.corrupt-${now}`);
  } catch {
    /* nothing to keep */
  }
}

/**
 * Delete the copies `quarantine` kept. Clearing data must remove these too,
 * or old history would survive a "clear" on disk.
 */
export function removeQuarantined(file: string): void {
  const prefix = `${basename(file)}.corrupt-`;
  let names: string[];
  try {
    names = readdirSync(dirname(file));
  } catch {
    return;
  }
  for (const name of names) {
    if (name.startsWith(prefix)) rmSync(join(dirname(file), name), { force: true });
  }
}

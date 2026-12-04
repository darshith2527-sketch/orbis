import { app, shell } from 'electron';
import { autoUpdater, type UpdateInfo } from 'electron-updater';
import { execFile } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { writePrivateFile } from './persistence/private-file';
import {
  RELEASES_OWNER,
  RELEASES_REPO,
  applyPrefsChange,
  describeUpdateError,
  loopbackFeed,
  parsePrefs,
  plainReleaseNotes,
  releasePageUrl,
  shouldAutoCheck,
  type UpdatePhase,
  type UpdatePrefs,
  type UpdateStatus,
} from '../shared/updates';

/**
 * Automatic updates, on top of electron-updater.
 *
 * - Nothing is checked until the user agrees (asked once, on first launch).
 * - Nothing is downloaded until the user asks; nothing is installed until they
 *   restart, or quit with an update ready.
 * - Integrity: every download is checked against the SHA-512 in the release's
 *   manifest (latest.yml / beta.yml) and thrown away if it differs.
 * - Authenticity: the manifest and files come over HTTPS from the release
 *   repository on GitHub, which only the maintainer can publish to. On a Mac,
 *   Apple's updater also refuses an app not signed by the same Developer ID as
 *   the running one; on Windows, a signed build checks the publisher name.
 * - Failure leaves the installed copy untouched and says what happened.
 * - User data lives outside the application (see INSTALL.md), so replacing the
 *   app never touches it. Before installing, open tabs are saved and a Time
 *   Machine snapshot is taken.
 *
 * Test hook: ORBIS_UPDATE_FEED=<http://127.0.0.1:port/> points the updater at
 * a local folder of release files instead of GitHub. Only loopback addresses
 * are accepted, so the variable cannot redirect updates to another machine.
 */

export interface UpdateHooks {
  /** Send the new status to the interface. */
  emit: (status: UpdateStatus) => void;
  /** Save everything the user has open; called right before installing. */
  beforeInstall: () => void;
}

/** The .app bundle that holds the running executable (macOS). */
function macBundlePath(): string {
  return resolve(process.execPath, '../../..');
}

/** Whether this Mac build carries a Developer ID signature, which Apple's updater requires. */
function macHasDeveloperId(): Promise<boolean> {
  return new Promise((done) => {
    execFile('codesign', ['-dv', '--verbose=2', macBundlePath()], (_err, stdout, stderr) => {
      done(/Authority=Developer ID Application/.test(`${stdout}\n${stderr}`));
    });
  });
}

export class UpdateService {
  private prefs: UpdatePrefs;
  private phase: UpdatePhase;
  private available: UpdateStatus['available'] = null;
  private percent: number | null = null;
  private error: string | null = null;
  private inPlace = false;
  private timer: NodeJS.Timeout | null = null;
  private readonly version = app.getVersion();
  private readonly feed = loopbackFeed(process.env.ORBIS_UPDATE_FEED);
  /** A packaged app, or a development run pointed at a local test feed. */
  private readonly enabled = app.isPackaged || this.feed !== null;

  constructor(
    private readonly file: string,
    private readonly hooks: UpdateHooks,
  ) {
    this.prefs = this.load();
    this.phase = this.enabled ? 'idle' : 'disabled';
  }

  /** Wire the updater and start automatic checks if the user agreed to them. */
  async start(): Promise<void> {
    if (!this.enabled) return;
    if (this.feed) {
      autoUpdater.setFeedURL({ provider: 'generic', url: this.feed });
      if (!app.isPackaged) autoUpdater.forceDevUpdateConfig = true;
    }
    autoUpdater.logger = {
      info: () => {},
      debug: () => {},
      warn: (m: unknown) => console.warn('[orbis] updater:', m),
      error: (m: unknown) => console.warn('[orbis] updater:', m),
    };
    autoUpdater.autoDownload = false;
    autoUpdater.fullChangelog = true;
    this.applyChannel();

    if (process.platform === 'darwin') {
      this.inPlace =
        (await macHasDeveloperId()) ||
        (this.feed !== null && process.env.ORBIS_UPDATE_ALLOW_UNSIGNED === '1');
    } else if (process.platform === 'linux') {
      // An AppImage can replace itself; a .deb is updated by the package manager.
      this.inPlace = !!process.env.APPIMAGE;
    } else {
      this.inPlace = true;
    }
    // Installing on quit only happens once the user has downloaded an update.
    autoUpdater.autoInstallOnAppQuit = this.inPlace;

    autoUpdater.on('checking-for-update', () => this.set('checking'));
    autoUpdater.on('update-available', (info) => {
      this.available = this.describe(info);
      this.finishedCheck();
      this.set('available');
    });
    autoUpdater.on('update-not-available', () => {
      this.available = null;
      this.finishedCheck();
      this.set('none');
    });
    autoUpdater.on('download-progress', (p) => {
      this.percent = Math.max(0, Math.min(100, Math.round(p.percent)));
      this.set('downloading');
    });
    autoUpdater.on('update-downloaded', (info) => {
      this.available = this.describe(info);
      this.percent = 100;
      this.set('ready');
    });
    autoUpdater.on('error', (err) => this.fail(err));

    this.timer = setInterval(() => this.maybeAutoCheck(), 30 * 60_000);
    this.timer.unref();
    // Let the window settle before the first network request.
    setTimeout(() => this.maybeAutoCheck(), 10_000).unref();
  }

  status(): UpdateStatus {
    return {
      version: this.version,
      prefs: { ...this.prefs },
      phase: this.phase,
      available: this.available,
      percent: this.percent,
      error: this.error,
      canInstallInPlace: this.inPlace,
    };
  }

  setPrefs(change: unknown): UpdateStatus {
    const before = this.prefs;
    this.prefs = applyPrefsChange(this.prefs, change);
    this.save();
    if (this.enabled && before.channel !== this.prefs.channel) {
      this.applyChannel();
      // What was found on the other channel no longer applies.
      if (this.phase === 'available' || this.phase === 'none') {
        this.available = null;
        this.phase = 'idle';
      }
    }
    // Saying yes for the first time checks straight away.
    if (before.autoCheck !== true && this.prefs.autoCheck === true) this.maybeAutoCheck();
    this.emit();
    return this.status();
  }

  async check(): Promise<UpdateStatus> {
    if (!this.enabled || this.busy()) return this.status();
    this.error = null;
    this.set('checking');
    try {
      await autoUpdater.checkForUpdates();
    } catch (err) {
      this.fail(err);
    }
    return this.status();
  }

  async download(): Promise<UpdateStatus> {
    if (!this.enabled || this.phase !== 'available') return this.status();
    if (!this.inPlace) {
      this.openPage();
      return this.status();
    }
    this.error = null;
    this.percent = 0;
    this.set('downloading');
    try {
      await autoUpdater.downloadUpdate();
    } catch (err) {
      this.fail(err);
    }
    return this.status();
  }

  install(): void {
    if (this.phase !== 'ready' || !this.inPlace) return;
    this.hooks.beforeInstall();
    // Not silent on Windows, so the installer can show progress; relaunch after.
    setImmediate(() => autoUpdater.quitAndInstall(false, true));
  }

  openPage(): void {
    const version = this.available?.version;
    void shell.openExternal(
      version
        ? releasePageUrl(version)
        : `https://github.com/${RELEASES_OWNER}/${RELEASES_REPO}/releases`,
    );
  }

  dispose(): void {
    if (this.timer) clearInterval(this.timer);
  }

  private busy(): boolean {
    return this.phase === 'checking' || this.phase === 'downloading' || this.phase === 'ready';
  }

  private maybeAutoCheck(): void {
    if (this.enabled && !this.busy() && shouldAutoCheck(this.prefs, Date.now())) void this.check();
  }

  private applyChannel(): void {
    const beta = this.prefs.channel === 'beta';
    autoUpdater.channel = beta ? 'beta' : 'latest';
    autoUpdater.allowPrerelease = beta;
    // Setting a channel turns downgrades on; ORBIS never installs an older
    // version, so leaving beta waits for a stable release that is newer.
    autoUpdater.allowDowngrade = false;
  }

  private describe(info: UpdateInfo): NonNullable<UpdateStatus['available']> {
    return {
      version: info.version,
      notes: plainReleaseNotes(info.releaseNotes),
      date: info.releaseDate || null,
      pageUrl: releasePageUrl(info.version),
    };
  }

  private finishedCheck(): void {
    this.prefs = { ...this.prefs, lastCheck: Date.now() };
    this.save();
  }

  private fail(err: unknown): void {
    console.warn('[orbis] update failed:', err instanceof Error ? err.message : err);
    this.error = describeUpdateError(err);
    this.percent = null;
    this.set('error');
  }

  private set(phase: UpdatePhase): void {
    this.phase = phase;
    if (phase !== 'error') this.error = null;
    this.emit();
  }

  private emit(): void {
    this.hooks.emit(this.status());
  }

  private load(): UpdatePrefs {
    try {
      return parsePrefs(JSON.parse(readFileSync(this.file, 'utf8')), this.version);
    } catch {
      return parsePrefs(null, this.version);
    }
  }

  private save(): void {
    try {
      writePrivateFile(this.file, JSON.stringify(this.prefs, null, 2));
    } catch (err) {
      console.warn('[orbis] could not save update settings:', err);
    }
  }
}

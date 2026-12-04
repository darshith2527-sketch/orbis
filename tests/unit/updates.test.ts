import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  CHECK_EVERY_MS,
  DEFAULT_PREFS,
  applyPrefsChange,
  describeUpdateError,
  isPrerelease,
  loopbackFeed,
  parsePrefs,
  plainReleaseNotes,
  releasePageUrl,
  shouldAutoCheck,
} from '../../src/shared/updates';
// @ts-expect-error: a plain .mjs build script, no type declarations
import { sectionFor } from '../../scripts/release-notes.mjs';

describe('update preferences', () => {
  it('start unasked, on the stable channel', () => {
    expect(parsePrefs(null, '0.1.0')).toEqual(DEFAULT_PREFS);
    expect(parsePrefs('garbage', '0.1.0')).toEqual(DEFAULT_PREFS);
  });

  it('default a beta build to the beta channel', () => {
    expect(parsePrefs(null, '0.2.0-beta.1').channel).toBe('beta');
    expect(isPrerelease('0.2.0-beta.1')).toBe(true);
    expect(isPrerelease('0.2.0')).toBe(false);
  });

  it('keep only well-formed stored values', () => {
    expect(parsePrefs({ autoCheck: 'yes', channel: 'nightly', lastCheck: -5 }, '1.0.0')).toEqual(
      DEFAULT_PREFS,
    );
    expect(parsePrefs({ autoCheck: true, channel: 'beta', lastCheck: 42 }, '1.0.0')).toEqual({
      autoCheck: true,
      channel: 'beta',
      lastCheck: 42,
    });
  });

  it('apply only the changes the interface may make', () => {
    const p = { ...DEFAULT_PREFS, lastCheck: 7 };
    expect(applyPrefsChange(p, { autoCheck: true })).toEqual({ ...p, autoCheck: true });
    expect(applyPrefsChange(p, { channel: 'beta' })).toEqual({ ...p, channel: 'beta' });
    // Ignored: wrong types, unknown channels, and fields the interface does not own.
    expect(applyPrefsChange(p, { autoCheck: 1, channel: 'x', lastCheck: 0 })).toEqual(p);
    expect(applyPrefsChange(p, null)).toEqual(p);
  });
});

describe('automatic checks', () => {
  const now = 1_000_000_000_000;
  it('never run without consent', () => {
    expect(shouldAutoCheck({ ...DEFAULT_PREFS, autoCheck: null }, now)).toBe(false);
    expect(shouldAutoCheck({ ...DEFAULT_PREFS, autoCheck: false }, now)).toBe(false);
  });
  it('run at most once per interval', () => {
    const yes = { ...DEFAULT_PREFS, autoCheck: true };
    expect(shouldAutoCheck(yes, now)).toBe(true);
    expect(shouldAutoCheck({ ...yes, lastCheck: now - 1000 }, now)).toBe(false);
    expect(shouldAutoCheck({ ...yes, lastCheck: now - CHECK_EVERY_MS }, now)).toBe(true);
  });
  it('run when the clock went backwards', () => {
    expect(shouldAutoCheck({ ...DEFAULT_PREFS, autoCheck: true, lastCheck: now + 1 }, now)).toBe(
      true,
    );
  });
});

describe('release notes', () => {
  it('become plain text: no markup, no scripts', () => {
    const html =
      '<h2>New</h2><ul><li>Faster <b>tabs</b></li><li>A &amp; B</li></ul><script>alert(1)</script><style>p{}</style><p>End</p>';
    const text = plainReleaseNotes(html);
    expect(text).not.toMatch(/[<>]/);
    expect(text).not.toContain('alert');
    expect(text).toContain('• Faster tabs');
    expect(text).toContain('• A & B');
    expect(text).toContain('End');
  });
  it('drop Markdown markers from a manifest', () => {
    expect(plainReleaseNotes('### Fixed\n\n- **Faster** tabs\n* Less memory')).toBe(
      'Fixed\n\n• Faster tabs\n• Less memory',
    );
  });
  it('join several releases', () => {
    expect(
      plainReleaseNotes([
        { version: '0.3.0', note: '<p>Three</p>' },
        { version: '0.2.0', note: null },
      ]),
    ).toBe('0.3.0\nThree\n\n0.2.0');
  });
  it('are empty when missing', () => {
    expect(plainReleaseNotes(null)).toBe('');
    expect(plainReleaseNotes(undefined)).toBe('');
  });

  it('come from the CHANGELOG section for the version', () => {
    const log = '# C\n\n## [0.2.0] - 2026-12-04\n\n- Two\n\n## [0.1.0]\n\n- One\n';
    expect(sectionFor(log, '0.2.0')).toBe('- Two');
    expect(sectionFor(log, '0.1.0')).toBe('- One');
    expect(sectionFor(log, '0.1')).toBeNull();
    expect(sectionFor(log, '9.9.9')).toBeNull();
  });
  it('exist in the real CHANGELOG for the version in package.json', () => {
    // The Release workflow refuses a tag without them (scripts/release-notes.mjs).
    const { version } = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string };
    expect(sectionFor(readFileSync('CHANGELOG.md', 'utf8'), version)).toBeTruthy();
  });
});

describe('the release page', () => {
  it('is in the public releases repository', () => {
    expect(releasePageUrl('1.2.0-beta.1')).toBe(
      'https://github.com/darshith2527-sketch/orbis-releases/releases/tag/v1.2.0-beta.1',
    );
  });
});

describe('the test feed (ORBIS_UPDATE_FEED)', () => {
  it('accepts only plain http to this computer', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(loopbackFeed('http://127.0.0.1:8710/')).toBe('http://127.0.0.1:8710/');
    expect(loopbackFeed('http://localhost:8710')).toBe('http://localhost:8710/');
    expect(loopbackFeed('http://[::1]:8710/')).toBe('http://[::1]:8710/');
    for (const bad of [
      'http://127.0.0.1.evil.com/',
      'http://localhost@evil.com/',
      'http://user:pw@127.0.0.1/',
      'https://127.0.0.1/',
      'file:///tmp/feed',
      'http://192.168.1.5/',
      'not a url',
    ]) {
      expect(loopbackFeed(bad)).toBeNull();
    }
    expect(loopbackFeed(undefined)).toBeNull();
  });
});

describe('update errors', () => {
  it('say what happened without a stack', () => {
    expect(describeUpdateError(new Error('sha512 checksum mismatch, expected x'))).toMatch(
      /did not match the published checksum/,
    );
    expect(describeUpdateError(new Error('Code signature at URL did not pass validation'))).toMatch(
      /not signed the same way/,
    );
    expect(describeUpdateError(new Error('net::ERR_INTERNET_DISCONNECTED'))).toMatch(
      /Could not reach GitHub/,
    );
    expect(describeUpdateError(new Error('HttpError: 404'))).toMatch(/No published release/);
    const other = describeUpdateError(new Error('weird\n    at foo (bar.js:1:1)'));
    expect(other).toMatch(/Nothing was changed/);
    expect(other).not.toContain('bar.js');
  });
});

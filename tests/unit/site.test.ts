import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
// @ts-expect-error: plain JavaScript modules for the website, no type declarations
import * as dl from '../../site/download.js';
// @ts-expect-error: a plain .mjs build helper, no type declarations
import { markdownToHtml } from '../../scripts/site-markdown.mjs';

const fixture = JSON.parse(readFileSync('site/dev/release.json', 'utf8'));

describe('the download section', () => {
  it('finds every installer in a release, ignoring blockmaps and manifests', () => {
    const found = dl.pickInstallers(fixture);
    expect(found.map((i: { id: string }) => i.id)).toEqual([
      'mac-arm64',
      'mac-x64',
      'win-x64',
      'linux-appimage',
      'linux-deb',
    ]);
    expect(found.map((i: { name: string }) => i.name)).not.toContain(
      'ORBIS-0.1.0-arm64.dmg.blockmap',
    );
    expect(found[0].sha256).toBe('ab'.repeat(32));
  });

  it('leaves out an installer the release does not have', () => {
    const noWin = {
      ...fixture,
      assets: fixture.assets.filter((a: { name: string }) => !a.name.endsWith('.exe')),
    };
    expect(dl.pickInstallers(noWin).some((i: { os: string }) => i.os === 'windows')).toBe(false);
  });

  it('shows nothing for a draft, a release with no installers, or garbage', () => {
    expect(dl.describeRelease({ ...fixture, draft: true })).toBeNull();
    expect(dl.describeRelease({ ...fixture, assets: [] })).toBeNull();
    expect(dl.describeRelease(null)).toBeNull();
    expect(dl.describeRelease({ message: 'Not Found' })).toBeNull();
    const r = dl.describeRelease(fixture);
    expect(r.version).toBe('0.1.0');
    expect(r.prerelease).toBe(false);
  });

  it('formats sizes and dates', () => {
    expect(dl.formatSize(118000000)).toBe('113 MB');
    expect(dl.formatSize(52428800)).toBe('50.0 MB');
    expect(dl.formatSize(0)).toBe('');
    expect(dl.formatDate('2026-12-04T09:00:00Z')).toBe('4 December 2026');
    expect(dl.formatDate('nope')).toBe('');
  });

  it('detects the operating system and, where reported, the Mac chip', async () => {
    const mac =
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15';
    expect(await dl.detectSystem({ userAgent: mac, platform: 'MacIntel' })).toEqual({
      os: 'mac',
      arch: null,
    });
    expect(
      await dl.detectSystem({
        userAgent: mac,
        userAgentData: {
          platform: 'macOS',
          getHighEntropyValues: async () => ({ architecture: 'arm' }),
        },
      }),
    ).toEqual({ os: 'mac', arch: 'arm' });
    expect(
      (
        await dl.detectSystem({
          userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
          platform: 'Win32',
        })
      ).os,
    ).toBe('windows');
    expect(
      (
        await dl.detectSystem({
          userAgent: 'Mozilla/5.0 (X11; Linux x86_64)',
          platform: 'Linux x86_64',
        })
      ).os,
    ).toBe('linux');
    expect(
      (
        await dl.detectSystem({
          userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8)',
          platform: 'Linux armv81',
        })
      ).os,
    ).toBeNull();
    expect(
      (
        await dl.detectSystem({
          userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)',
          platform: 'iPhone',
        })
      ).os,
    ).toBeNull();
  });

  it('recommends a Mac download only when the chip is known', () => {
    const all = dl.pickInstallers(fixture);
    expect(dl.recommended(all, { os: 'mac', arch: null })).toBeNull();
    expect(dl.recommended(all, { os: 'mac', arch: 'arm' }).id).toBe('mac-arm64');
    expect(dl.recommended(all, { os: 'mac', arch: 'x86' }).id).toBe('mac-x64');
    expect(dl.recommended(all, { os: 'windows', arch: null }).id).toBe('win-x64');
    expect(dl.recommended(all, { os: 'linux', arch: null }).id).toBe('linux-appimage');
    expect(dl.recommended(all, { os: null, arch: null })).toBeNull();
  });

  it('reads releases only from the public releases repository', () => {
    expect(dl.LATEST_API).toBe(
      'https://api.github.com/repos/darshith2527-sketch/orbis-releases/releases/latest',
    );
  });
});

describe('the website Markdown converter', () => {
  it('escapes everything a document could use to inject markup', () => {
    const html = markdownToHtml(
      'A <script>alert(1)</script> and [x](javascript:alert(1)) and `<b>`',
    );
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('javascript:');
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('<code>&lt;b&gt;</code>');
  });

  it('converts headings, lists, tables, code and links', () => {
    const md = [
      '# Title',
      '',
      '## Where your data is kept',
      '',
      '- **One** item',
      '  continued',
      '- See [privacy](PRIVACY.md#updates)',
      '',
      '1. First',
      '2. Second',
      '',
      '| A | B |',
      '| --- | --- |',
      '| `x` | y |',
      '',
      '```bash',
      'npm run dev',
      '```',
      '',
      'Visit https://example.com/page.',
    ].join('\n');
    const html = markdownToHtml(md, {
      rewrite: (u: string) => u.replace('PRIVACY.md', 'privacy.html'),
    });
    expect(html).not.toContain('Title'); // the page supplies its own title
    expect(html).toContain('<h2 id="where-your-data-is-kept">');
    expect(html).toContain('<li><strong>One</strong> item continued</li>');
    expect(html).toContain('<a href="privacy.html#updates">privacy</a>');
    expect(html).toContain('<ol><li>First</li><li>Second</li></ol>');
    expect(html).toContain('<td><code>x</code></td>');
    expect(html).toContain('<pre><code>npm run dev</code></pre>');
    expect(html).toContain('<a href="https://example.com/page" rel="noopener">');
  });

  it('stops before the maintainer notes', () => {
    const html = markdownToHtml(
      '## Uninstalling\n\nText\n\n## For maintainers: signing\n\nSecret steps',
      {
        stopAt: 'For maintainers',
      },
    );
    expect(html).toContain('Uninstalling');
    expect(html).not.toContain('Secret steps');
  });
});

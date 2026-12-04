// The download section: reads the latest published release of ORBIS from
// GitHub and offers the right installer for the visitor's computer.
//
// Everything shown comes from the release itself (version, date, file names,
// sizes, checksums). If there is no release yet, or GitHub can't be reached,
// the page says so and links to the releases page; it never shows a button
// that leads nowhere.

export const OWNER = 'darshith2527-sketch';
export const REPO = 'orbis-releases';
export const RELEASES_PAGE = `https://github.com/${OWNER}/${REPO}/releases`;
export const LATEST_API = `https://api.github.com/repos/${OWNER}/${REPO}/releases/latest`;

/** The installers ORBIS publishes, in the order they are offered. */
export const INSTALLERS = [
  {
    id: 'mac-arm64',
    os: 'mac',
    label: 'macOS, Apple Silicon',
    note: 'M1 or later',
    test: /-arm64\.dmg$/,
  },
  { id: 'mac-x64', os: 'mac', label: 'macOS, Intel', note: 'Intel processor', test: /-x64\.dmg$/ },
  {
    id: 'win-x64',
    os: 'windows',
    label: 'Windows',
    note: '64-bit installer (.exe)',
    test: /\.exe$/,
  },
  {
    id: 'linux-appimage',
    os: 'linux',
    label: 'Linux, AppImage',
    note: 'Any distribution',
    test: /\.AppImage$/,
  },
  { id: 'linux-deb', os: 'linux', label: 'Linux, .deb', note: 'Debian, Ubuntu', test: /\.deb$/ },
];

export const OS_NAMES = { mac: 'macOS', windows: 'Windows', linux: 'Linux' };

/** Match each installer to a release asset. Installers with no asset are left out. */
export function pickInstallers(release) {
  const assets = Array.isArray(release?.assets) ? release.assets : [];
  const found = [];
  for (const inst of INSTALLERS) {
    const asset = assets.find(
      (a) => typeof a?.name === 'string' && inst.test.test(a.name) && !a.name.endsWith('.blockmap'),
    );
    if (asset && typeof asset.browser_download_url === 'string') {
      found.push({
        ...inst,
        name: asset.name,
        url: asset.browser_download_url,
        size: Number(asset.size) || 0,
        sha256:
          typeof asset.digest === 'string' && asset.digest.startsWith('sha256:')
            ? asset.digest.slice(7)
            : null,
      });
    }
  }
  return found;
}

/** The parts of a release the page shows, or null if it isn't a usable published release. */
export function describeRelease(release) {
  if (!release || release.draft || typeof release.tag_name !== 'string') return null;
  const installers = pickInstallers(release);
  if (!installers.length) return null;
  return {
    version: release.tag_name.replace(/^v/, ''),
    date: release.published_at || null,
    pageUrl: typeof release.html_url === 'string' ? release.html_url : RELEASES_PAGE,
    prerelease: !!release.prerelease,
    installers,
  };
}

/** "123.4 MB" */
export function formatSize(bytes) {
  if (!bytes) return '';
  const mb = bytes / (1024 * 1024);
  return mb >= 100 ? `${Math.round(mb)} MB` : `${mb.toFixed(1)} MB`;
}

/** "4 December 2026" */
export function formatDate(iso) {
  const d = iso ? new Date(iso) : null;
  if (!d || Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

/**
 * The visitor's system, from what the browser says. `arch` is 'arm' or 'x86'
 * only where the browser reports it (Chromium-based browsers); Safari and
 * Firefox on a Mac don't, so the visitor chooses.
 */
export async function detectSystem(nav) {
  const n = nav || {};
  const platform = (n.userAgentData?.platform || n.platform || '').toLowerCase();
  const ua = (n.userAgent || '').toLowerCase();
  let os = null;
  if (/mac|iphone|ipad/.test(platform) || /mac os x|macintosh/.test(ua)) os = 'mac';
  else if (/win/.test(platform) || /windows/.test(ua)) os = 'windows';
  else if (/linux|x11/.test(platform) || /linux|x11/.test(ua)) os = 'linux';
  if (/android/.test(ua) || /iphone|ipad/.test(ua)) os = null; // phones can't run ORBIS
  let arch = null;
  try {
    const hints = await n.userAgentData?.getHighEntropyValues?.(['architecture']);
    if (hints?.architecture === 'arm' || hints?.architecture === 'x86') arch = hints.architecture;
  } catch {
    /* not offered */
  }
  return { os, arch };
}

/** Which installer to put first for this system. */
export function recommended(installers, system) {
  const forOs = installers.filter((i) => i.os === system.os);
  if (!forOs.length) return null;
  if (system.os === 'mac') {
    // Safari and Firefox don't say which chip a Mac has; then the visitor chooses.
    if (system.arch === 'x86') return forOs.find((i) => i.id === 'mac-x64') || null;
    if (system.arch === 'arm') return forOs.find((i) => i.id === 'mac-arm64') || null;
    return null;
  }
  return forOs[0];
}

// ---------------------------------------------------------------- the page

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') node.className = v;
    else node.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of children.flat()) {
    if (c !== null && c !== undefined && c !== false) node.append(c);
  }
  return node;
}

async function loadRelease() {
  const local = ['localhost', '127.0.0.1'].includes(location.hostname);
  const fixture = local && new URLSearchParams(location.search).get('fixture');
  const url = fixture ? `dev/${fixture.replace(/[^\w-]/g, '')}.json` : LATEST_API;
  const res = await fetch(url, { headers: { Accept: 'application/vnd.github+json' } });
  if (res.status === 404) return { state: 'none' };
  if (!res.ok) return { state: 'error' };
  const release = describeRelease(await res.json());
  return release ? { state: 'ok', release } : { state: 'none' };
}

function renderUnavailable(root, state) {
  root.replaceChildren(
    el(
      'div',
      { class: 'notice' },
      el(
        'p',
        { class: 'notice-title' },
        state === 'none'
          ? 'No release has been published yet.'
          : 'Could not reach GitHub just now.',
      ),
      el(
        'p',
        {},
        state === 'none'
          ? 'ORBIS is getting ready for its first public release. Installers will appear here, and on the releases page, as soon as it is out.'
          : 'The download list comes from GitHub. Try again in a moment, or open the releases page directly.',
      ),
      el('a', { class: 'button', href: RELEASES_PAGE, rel: 'noopener' }, 'Open the releases page'),
    ),
  );
}

function installerCard(inst, primary) {
  return el(
    'li',
    { class: primary ? 'installer primary' : 'installer' },
    el(
      'div',
      { class: 'installer-text' },
      el(
        'p',
        { class: 'installer-label' },
        inst.label,
        primary ? el('span', { class: 'tag' }, 'Recommended for you') : null,
      ),
      el(
        'p',
        { class: 'installer-meta' },
        `${inst.note} · ${inst.name} · ${formatSize(inst.size)}`,
      ),
      inst.sha256
        ? el('p', { class: 'installer-hash' }, 'SHA-256 ', el('code', {}, inst.sha256))
        : null,
    ),
    el(
      'a',
      { class: primary ? 'button accent' : 'button', href: inst.url, download: inst.name },
      'Download',
    ),
  );
}

function renderRelease(root, release, system) {
  const best = recommended(release.installers, system);
  const oses = [...new Set(release.installers.map((i) => i.os))];
  let current = best?.os || (oses.includes(system.os) ? system.os : oses[0]);

  const tabs = el('div', { class: 'os-tabs', role: 'tablist', 'aria-label': 'Operating system' });
  const list = el('ul', { class: 'installers' });
  const macHelp = el(
    'p',
    { class: 'hint' },
    'Not sure which Mac you have? Apple menu → About This Mac: "Chip" means Apple Silicon (M1 or later), "Processor" means Intel.',
  );
  const show = (os) => {
    current = os;
    for (const b of tabs.children) {
      const on = b.dataset.os === os;
      b.setAttribute('aria-selected', String(on));
      b.className = on ? 'os-tab active' : 'os-tab';
    }
    list.replaceChildren(
      ...release.installers
        .filter((i) => i.os === os)
        .map((i) => installerCard(i, best && i.id === best.id)),
    );
    macHelp.hidden = os !== 'mac';
  };
  for (const os of oses) {
    const b = el('button', { type: 'button', role: 'tab', 'data-os': os }, OS_NAMES[os]);
    b.addEventListener('click', () => show(os));
    tabs.append(b);
  }

  const detected = system.os
    ? `Showing ${OS_NAMES[system.os]}, which this computer appears to run.`
    : 'Choose your operating system. ORBIS runs on computers, not on phones or tablets.';
  root.replaceChildren(
    el(
      'div',
      { class: 'release-meta' },
      el(
        'p',
        { class: 'version' },
        `ORBIS ${release.version}`,
        release.prerelease ? el('span', { class: 'tag' }, 'Beta') : null,
      ),
      el(
        'p',
        { class: 'release-date' },
        release.date ? `Released ${formatDate(release.date)} · ` : '',
        el('a', { href: release.pageUrl, rel: 'noopener' }, 'Release notes and all files'),
      ),
    ),
    el('p', { class: 'hint' }, detected),
    tabs,
    list,
    macHelp,
  );
  show(current);
}

export async function initDownloads(root) {
  if (!root) return;
  const [system, result] = await Promise.all([
    detectSystem(navigator),
    loadRelease().catch(() => ({ state: 'error' })),
  ]);
  if (result.state !== 'ok') renderUnavailable(root, result.state);
  else renderRelease(root, result.release, system);
}

if (typeof document !== 'undefined') {
  initDownloads(document.getElementById('download-panel'));
}

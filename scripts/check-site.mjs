// Check every link on the built website (site-dist/) and every download.
//
//   node scripts/check-site.mjs                    links, plus downloads if a release exists
//   node scripts/check-site.mjs --require-release  also fail when no release is published
//   node scripts/check-site.mjs --offline          internal links and anchors only
//
// Internal: each linked file exists, and each #anchor exists in it.
// External: each address answers without an error (after redirects).
// Downloads: each installer the download section would offer is fetched (the
// first bytes only) and its size matches what the release says.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { LATEST_API, describeRelease } from '../site/download.js';

const OUT = join(process.cwd(), 'site-dist');
const offline = process.argv.includes('--offline');
const requireRelease = process.argv.includes('--require-release');
const problems = [];
const notes = [];

if (!existsSync(OUT)) {
  console.error('site-dist/ is missing. Run node scripts/build-site.mjs first.');
  process.exit(1);
}

const pages = readdirSync(OUT).filter((f) => f.endsWith('.html'));
const ids = new Map(
  pages.map((p) => [
    p,
    new Set([...readFileSync(join(OUT, p), 'utf8').matchAll(/\sid="([^"]+)"/g)].map((m) => m[1])),
  ]),
);
const external = new Map(); // url -> pages that use it

for (const page of pages) {
  const html = readFileSync(join(OUT, page), 'utf8');
  for (const [, attr, raw] of html.matchAll(/\s(href|src)="([^"]+)"/g)) {
    const url = raw.replace(/&amp;/g, '&');
    if (/^https?:/i.test(url)) {
      if (!external.has(url)) external.set(url, new Set());
      external.get(url).add(page);
      continue;
    }
    if (/^(mailto:|data:)/.test(url)) continue;
    const [path, hash] = url.split('#');
    const target = path || page;
    if (!existsSync(join(OUT, target))) {
      problems.push(`${page}: ${attr}="${url}" — ${target} does not exist`);
      continue;
    }
    if (hash && target.endsWith('.html') && !ids.get(target)?.has(hash)) {
      problems.push(`${page}: ${attr}="${url}" — no element with id "${hash}" in ${target}`);
    }
  }
}
console.log(`Internal links checked on ${pages.length} pages.`);

async function status(url, init = {}) {
  try {
    const res = await fetch(url, {
      redirect: 'follow',
      headers: { 'User-Agent': 'orbis-site-link-check', ...(init.headers || {}) },
      signal: AbortSignal.timeout(20_000),
      ...init,
    });
    return res;
  } catch (err) {
    return { ok: false, status: 0, statusText: String(err.cause?.code || err.message) };
  }
}

if (!offline) {
  for (const [url, used] of external) {
    // A GET reading only the start: some sites refuse HEAD.
    const res = await status(url, { headers: { Range: 'bytes=0-0' } });
    if (!res.ok && res.status !== 206) {
      problems.push(
        `${url} — ${res.status || 'no answer'} ${res.statusText || ''} (on ${[...used].join(', ')})`,
      );
    }
    res.body?.cancel?.();
  }
  console.log(`External links checked: ${external.size}.`);

  const res = await status(LATEST_API, { headers: { Accept: 'application/vnd.github+json' } });
  if (res.status === 404) {
    (requireRelease ? problems : notes).push(
      'No published release yet: the download section says so.',
    );
  } else if (!res.ok) {
    problems.push(`GitHub API ${LATEST_API} — ${res.status}`);
  } else {
    const release = describeRelease(await res.json());
    if (!release) {
      problems.push('The latest release has no installers the download section recognises.');
    } else {
      for (const inst of release.installers) {
        const r = await status(inst.url, { headers: { Range: 'bytes=0-0' } });
        const total =
          Number((r.headers?.get?.('content-range') || '').split('/')[1]) ||
          Number(r.headers?.get?.('content-length'));
        r.body?.cancel?.();
        if (!(r.ok || r.status === 206))
          problems.push(`${inst.name} — download answered ${r.status}`);
        else if (total && total !== inst.size)
          problems.push(`${inst.name} — size ${total}, release says ${inst.size}`);
        else console.log(`OK  ${inst.name}  ${inst.size} bytes`);
      }
      const missing = ['mac-arm64', 'mac-x64', 'win-x64', 'linux-appimage', 'linux-deb'].filter(
        (id) => !release.installers.some((i) => i.id === id),
      );
      if (missing.length) problems.push(`Release ${release.version} lacks: ${missing.join(', ')}`);
    }
  }
}

for (const n of notes) console.log(`Note: ${n}`);
if (problems.length) {
  console.error(`\n${problems.length} problem(s):`);
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}
console.log('All links work.');

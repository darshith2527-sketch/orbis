// Build the ORBIS website into site-dist/.
//
//   node scripts/build-site.mjs          the site as published
//   node scripts/build-site.mjs --dev    plus site/dev/ fixtures, for local testing
//
// The install guide, privacy policy and terms are generated from INSTALL.md,
// PRIVACY.md and TERMS.md, so the website, the app and the repository always
// show the same text. SITE_DOMAIN (e.g. orbis.example) adds a CNAME file for a
// custom domain on GitHub Pages.
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { markdownToHtml, escapeHtml } from './site-markdown.mjs';

const ROOT = process.cwd();
const SRC = join(ROOT, 'site');
const OUT = join(ROOT, 'site-dist');
const dev = process.argv.includes('--dev');

const partials = readFileSync(join(SRC, 'partials.html'), 'utf8');
const part = (name) => {
  const m = new RegExp(`<!--${name}-->\\n([\\s\\S]*?)(?=\\n<!--\\w+-->|$)`).exec(partials);
  if (!m) throw new Error(`partials.html has no ${name}`);
  return m[1].trim();
};
const header = part('header');
const footer = part('footer');

const LINKS = {
  'PRIVACY.md': 'privacy.html',
  'TERMS.md': 'terms.html',
  'INSTALL.md': 'install.html',
};
const rewrite = (url) => {
  const [file, hash] = url.split('#');
  if (LINKS[file]) return LINKS[file] + (hash ? `#${hash}` : '');
  return url;
};

const CSP =
  "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self' https://api.github.com; base-uri 'none'; form-action 'none'";

function page({ title, description, body }) {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta http-equiv="Content-Security-Policy" content="${CSP}" />
    <meta name="referrer" content="strict-origin-when-cross-origin" />
    <title>${escapeHtml(title)} — ORBIS</title>
    <meta name="description" content="${escapeHtml(description)}" />
    <link rel="icon" href="assets/favicon.png" />
    <link rel="stylesheet" href="styles.css" />
  </head>
  <body>
    ${header}
    <main id="main" class="wrap doc">
${body}
    </main>
    ${footer}
  </body>
</html>
`;
}

function docPage(file, { title, description, out, stopAt, note }) {
  const md = readFileSync(join(ROOT, file), 'utf8');
  const html = markdownToHtml(md, { rewrite, stopAt });
  const body = `      <h1>${escapeHtml(title)}</h1>
      ${note ? `<p class="source">${note}</p>` : ''}
${html}`;
  writeFileSync(join(OUT, out), page({ title, description, body }));
}

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

const index = readFileSync(join(SRC, 'index.html'), 'utf8')
  .replace('<!--#header-->', header)
  .replace('<!--#footer-->', footer);
if (index.includes('<!--#')) throw new Error('index.html has an unfilled partial');
writeFileSync(join(OUT, 'index.html'), index);

docPage('INSTALL.md', {
  title: 'Installing ORBIS',
  description:
    'How to install, update and uninstall ORBIS on macOS, Windows and Linux, and fix common problems.',
  out: 'install.html',
  stopAt: 'For maintainers',
});
docPage('PRIVACY.md', {
  title: 'Privacy policy',
  description: 'What ORBIS stores on your computer and what, if anything, leaves it.',
  out: 'privacy.html',
  note: 'The same policy is in the app, under Settings → Privacy.',
});
docPage('TERMS.md', {
  title: 'Terms of use',
  description: 'The terms for using ORBIS.',
  out: 'terms.html',
  note: 'The same terms are in the app, under Settings → Privacy.',
});
writeFileSync(
  join(OUT, '404.html'),
  page({
    title: 'Page not found',
    description: 'This page does not exist.',
    body: `      <h1>Page not found</h1>
      <p>There is no page at this address. <a href="index.html">Go to the ORBIS home page</a> or <a href="index.html#download">download ORBIS</a>.</p>`,
  }),
);

for (const f of ['styles.css', 'download.js']) cpSync(join(SRC, f), join(OUT, f));
cpSync(join(SRC, 'assets'), join(OUT, 'assets'), { recursive: true });
if (dev && existsSync(join(SRC, 'dev')))
  cpSync(join(SRC, 'dev'), join(OUT, 'dev'), { recursive: true });
// GitHub Pages: serve files as they are (no Jekyll), and the custom domain if one is set.
writeFileSync(join(OUT, '.nojekyll'), '');
if (process.env.SITE_DOMAIN)
  writeFileSync(join(OUT, 'CNAME'), `${process.env.SITE_DOMAIN.trim()}\n`);

console.log(`Built the website into site-dist/${dev ? ' (with dev fixtures)' : ''}`);

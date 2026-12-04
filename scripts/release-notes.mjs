// Print the CHANGELOG.md section for one version, for the GitHub release and
// the update manifest. Fails (exit 1) when the version has no section, so a
// release cannot go out without notes.
//
//   node scripts/release-notes.mjs 0.2.0 > release-notes.md
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export function sectionFor(changelog, version) {
  const lines = changelog.split('\n');
  const escaped = version.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const start = lines.findIndex((l) => new RegExp(`^## \\[${escaped}\\]`).test(l));
  if (start < 0) return null;
  let end = lines.findIndex((l, i) => i > start && l.startsWith('## '));
  if (end < 0) end = lines.length;
  const body = lines
    .slice(start + 1, end)
    .join('\n')
    .trim();
  return body || null;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const version = (process.argv[2] ?? '').replace(/^v/, '');
  const notes = version ? sectionFor(readFileSync('CHANGELOG.md', 'utf8'), version) : null;
  if (!notes) {
    console.error(`CHANGELOG.md has no "## [${version}]" section with notes.`);
    process.exit(1);
  }
  process.stdout.write(`${notes}\n`);
}

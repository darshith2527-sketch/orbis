# Releasing ORBIS

## Versions

ORBIS uses [Semantic Versioning](https://semver.org): `MAJOR.MINOR.PATCH`.

- **PATCH** (0.1.0 → 0.1.1): fixes only.
- **MINOR** (0.1.1 → 0.2.0): new features; nothing a user relies on goes away.
- **MAJOR** (0.x → 1.0.0, 1.x → 2.0.0): a change that breaks something users or their saved data
  rely on. Saved data is always migrated forward (see `src/main/persistence/session.ts`), never
  thrown away.

The version lives in `package.json` and nowhere else. A release is the git tag `v<version>`.

## Channels

| Channel | Versions | Who gets them |
| --- | --- | --- |
| Stable | `1.4.0` | Everyone (the default). |
| Beta | `1.5.0-beta.1`, `1.5.0-beta.2`, … | People who choose Beta in Settings → Updates. They also get every stable release. |

A beta version is published as a GitHub **pre-release**; a stable one as a normal release. ORBIS
never installs an older version, so someone who leaves Beta keeps their beta until a newer stable
release comes out.

## Where releases go

Installers and update manifests are published to the public repository
[`darshith2527-sketch/orbis-releases`](https://github.com/darshith2527-sketch/orbis-releases).
It holds releases only; the source stays in its own repository. ORBIS reads from it when it checks
for updates, without any token.

Each release contains:

| File | What it is |
| --- | --- |
| `ORBIS-<v>-arm64.dmg`, `ORBIS-<v>-x64.dmg` | Mac installers |
| `ORBIS-<v>-arm64.zip`, `ORBIS-<v>-x64.zip` | What a Mac update downloads |
| `ORBIS-<v>-x64.exe` | Windows installer, also what a Windows update downloads |
| `ORBIS-<v>-x86_64.AppImage`, `ORBIS-<v>-amd64.deb` | Linux |
| `latest*.yml` (stable) or `beta*.yml` (beta) | Update manifests: the version, file names, sizes and SHA-512 checksums |
| `*.blockmap` | Lets an update download only the parts that changed |

## One-time setup (maintainer)

1. Create the public repository `orbis-releases` on GitHub, with **Add a README** ticked. It
   needs at least one commit, because each release's tag is made on its default branch.
2. Create a fine-grained personal access token: Settings → Developer settings → Fine-grained
   tokens → Generate. Repository access: only `orbis-releases`. Permissions: Contents → Read and
   write. Nothing else.
3. In the **source** repository: Settings → Secrets and variables → Actions → New secret,
   named `RELEASES_TOKEN`, with that token as the value.

Without `RELEASES_TOKEN` the workflow still builds every installer and keeps them as workflow
artifacts, but publishes nothing.

## Making a release

1. In `CHANGELOG.md`, rename `## [Unreleased]` to `## [0.2.0] - 2026-12-04` (the new version and
   today's date), and start a new empty `## [Unreleased]` above it. Write the notes for users:
   what changed for them, not how.
2. Set the version: `npm version 0.2.0 --no-git-tag-version` (or `0.2.0-beta.1` for a beta).
3. Commit both files, then tag and push:

   ```bash
   git tag v0.2.0
   git push origin HEAD v0.2.0
   ```

4. The Release workflow checks that the tag matches `package.json` and that the changelog has a
   section for it, runs the tests, builds every platform, and creates a **draft** release in
   `orbis-releases` with the notes and all files.
5. Open the draft, check it, and click **Publish release**. Only then do users' copies of ORBIS
   see it. A draft can be deleted with no effect on anyone.

## If a release is bad

- Not yet published: delete the draft.
- Published: publish a fixed version with a higher number as soon as possible. Deleting a
  published release stops new checks from offering it, but copies that already updated keep it.
  Never reuse a version number.
- A security fix follows the same path, faster; see SECURITY.md → "Urgent security updates".

## The website

The website's source is `site/`. The install guide, privacy policy and terms pages are generated
from `INSTALL.md`, `PRIVACY.md` and `TERMS.md`, so editing those files updates the site too.

- **Build and preview:** `node scripts/build-site.mjs --dev`, then serve `site-dist/` (for example
  `python3 -m http.server 8720 --directory site-dist`). Add `?fixture=release` to the address to
  see the download section with a sample release (`site/dev/release.json`, never published).
- **Check links:** `node scripts/check-site.mjs` checks every link and anchor, and every installer
  of the latest release (it fetches the first byte and compares sizes).
- **Publish:** the Website workflow (`.github/workflows/site.yml`) runs on every push to `main`
  that touches the site or those documents. It builds, checks internal links, pushes `site-dist/`
  to the `gh-pages` branch of `orbis-releases` with `RELEASES_TOKEN`, then checks external links
  and downloads. It also runs every morning to catch a broken download.
- **Turn on Pages (once):** in `orbis-releases`, Settings → Pages → Source: Deploy from a branch,
  `gh-pages`, `/ (root)`. The site is then at
  `https://darshith2527-sketch.github.io/orbis-releases/`.
- **Contact links:** the site sends bug reports and private security reports to `orbis-releases`
  (the source repository is private). Keep Issues on there, and turn on Settings → Security →
  Private vulnerability reporting.
- **A custom domain:** buy it from any registrar. In the source repository, Settings → Secrets and
  variables → Actions → Variables, add `SITE_DOMAIN` with the name (for example
  `orbis.example`). At the registrar, point it at GitHub Pages: a `CNAME` record to
  `darshith2527-sketch.github.io` for a subdomain such as `www`, or `A` records to
  185.199.108.153, 185.199.109.153, 185.199.110.153 and 185.199.111.153 for the bare domain. Run
  the Website workflow, then in `orbis-releases` → Settings → Pages tick **Enforce HTTPS** once
  the certificate is issued.
- **Screenshots** are in `site/assets/` and must be real. Take them from a packaged build; replace
  them when the interface changes.

## Testing an update before publishing

An installed ORBIS can be pointed at a local folder instead of GitHub, to test the whole
check → download → verify → install path:

```bash
npx http-server dist -p 8710   # or any static file server, serving the newer build's dist/
```

```bash
ORBIS_UPDATE_FEED=http://127.0.0.1:8710/ /Applications/ORBIS.app/Contents/MacOS/ORBIS
```

ORBIS accepts this only for a loopback address. On a Mac without a Developer ID build, add
`ORBIS_UPDATE_ALLOW_UNSIGNED=1` to exercise the download and checksum steps; Apple's updater then
refuses to install, which is the failure path. To test a corrupted download, edit a `sha512` in
the served `latest-mac.yml`: ORBIS must refuse it.

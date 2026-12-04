# ORBIS — release roadmap

Every item from the development-to-release checklist, with where it actually stands. An item is
ticked only when it is built **and** checked (by a test, or by running the app). This file is
updated with each commit that changes a status.

✅ done and verified · 🟡 partly done (the note says what is missing) · ⬜ not started ·
👤 needs you: a decision, an account, money, or a device only you have

Last updated: 2026-12-04 (Phase 9: automatic updates)

---

## Phase 1 — Product foundation and architecture

| | Item | Notes |
| --- | --- | --- |
| ✅ | Identity, name, tagline, design direction | ORBIS, "The web, connected."; `PRODUCT.md`, `DESIGN.md`. Name not trademark-checked |
| ✅ | Target users and the problems ORBIS solves | `PRODUCT.md`: target users are everyone who researches across many tabs; students are the primary users |
| ✅ | The ten signature features | `PRODUCT.md`; status in Phase 4 |
| ✅ | Minimum viable release | Decided; `PRODUCT.md` |
| ✅ | Features essential for the first public version | Decided: Workspaces, Tab Groups, Session Time Machine in 1.0; AI assistant, Split View, Focus Mode in 1.1. `PRODUCT.md` |
| ✅ | Browser engine choice and its implications | `ENGINE.md`: alternatives, licensing, distribution (size, signing, no DRM video), the Electron update duty and the upgrade checklist. Websites now get a plain Chrome user agent so Google sign-in is not refused. ORBIS itself is open source under MIT (`LICENSE`) |
| ✅ | Desktop application architecture | `ARCHITECTURE.md` |
| ✅ | Frontend, backend, storage and communication architecture | `ARCHITECTURE.md`, `DATABASE.md`, `src/shared/ipc.ts` |
| ✅ | Tab and navigation-history data models | `src/shared/types.ts` |
| ✅ | How browser data is stored locally | JSON files in the user-data folder, atomic writes |
| ✅ | Modular project structure | engine / browser / persistence / renderer |
| ✅ | Git, branches, commits, documentation | Branch and commit rules in `README.md` → Git |
| ✅ | Development, testing and production environments | `README.md` → Environments; CI on GitHub Actions runs typecheck, tests and a production build on Linux, macOS and Windows for every push |

## Phase 2 — Core browser engine

| | Item | Notes |
| --- | --- | --- |
| ✅ | Launch the browser | Dev and packaged macOS build |
| ✅ | Open real websites | |
| ✅ | Address bar and URL navigation | |
| ✅ | Search queries from the address bar | `src/shared/omnibox.ts`; `localhost` and IP addresses default to http |
| ✅ | Back, Forward | Back from a tab's first page returns to the Start page; on a tab a link opened, it closes the tab and returns to the one that opened it (as Safari does) |
| ✅ | Reload, Stop | Stop removes the page that never loaded (not kept in History either) and restores any forward branch it cut; a stopped Back or Forward returns to the page on screen |
| ✅ | New tabs, closing, switching | |
| ✅ | Tab duplication | Tab right-click menu or Command Center; copies the pages and the place in them; copies are not counted as new visits |
| ✅ | Independent history per tab | Invariant I9 |
| ✅ | Many simultaneous tabs | 33 tabs open and loaded in 3.6 s (local pages); closing 19 in a row; validation passed throughout. Memory with many real sites not yet measured (Phase 6) |
| ✅ | Forward history cut on a new navigation | Invariant I7 |
| ✅ | Redirects and failed navigations | 301→302 chains keep only the final page, typed or clicked; DNS failure and refused connection show the error panel with Retry; a 404 shows the site's own page |
| ✅ | Invalid URLs | Empty, malformed and over-long input refused with history untouched; `javascript:`, `file:` and `chrome:` become web searches, never opened |
| ✅ | Browser crashes and unexpected closures | Session survives quit and relaunch, and a hard kill (`kill -9`): tabs, paths and positions came back exactly; a crashed page shows "This page crashed" with Reload, other tabs unaffected; a crashed background tab reloads when opened. Verified by crashing a page |
| ✅ | Action logging | Every action, contiguous sequence numbers |
| ✅ | History consistency validation | 12 invariants checked after every action |
| ✅ | Edge-case tests | 272 automated tests, plus a 37-check live walkthrough of this whole phase (`IMPLEMENTATION_STATUS.md`) |

## Phase 3 — Professional browser interface

| | Item | Notes |
| --- | --- | --- |
| ✅ | Design system | `DESIGN.md`: every colour, size, radius, shadow and curve is a token taken from the ORBIS mockup; shared primitives for every control, card, page and confirmation |
| ✅ | Typography, spacing, colours, icons | One 10-step type scale, no one-off sizes or raw colours left in components (logos excepted); every page restyled to the mockup's cards; Lucide icons throughout |
| ✅ | Toolbar, address bar, tab strip, sidebar, start page | |
| ✅ | Loading, error and empty states | |
| ✅ | Menus and context menus | Native right-click menus. Pages: links (open in a background tab, copy), images, selected text (copy, search the web), text fields (undo to select all), else Back/Forward/Reload. Tabs: Reload, Duplicate, Copy Link, Close, Close Other Tabs |
| ✅ | Dialogs and confirmation prompts | One `Confirm` for every destructive action (Cancel focused, Esc cancels); permission bar; Command Center dialog |
| ✅ | Keyboard shortcuts | ⌘T ⌘W ⌘R ⌘L ⌘K ⌘[ ⌘] ⌘D, ⌘1–9, Ctrl+Tab / Ctrl+Shift+Tab, all also while a web page has focus (verified with real key presses); listed in Settings |
| ✅ | Hover, focus and active states | Defined once in the primitives: hover, pressed, keyboard focus ring, disabled with a reason |
| ✅ | Animations | Four entrance animations and the loading sliver, one curve, 140–200 ms, each marking something arriving; off with reduced motion |
| ✅ | Different window sizes | Checked at 1440×900 and 900×600: below 1180 px the sidebar becomes icons and the inspector steps aside; menu bar hidden on Windows/Linux, which had pushed the sidebar's bottom off screen |
| ✅ | Light and dark modes | Dark only in 1.0, as decided; tokens are ready for a light ramp after 1.0 |
| ✅ | Visual consistency across screens | Every screen screenshotted at two sizes; the older pages now match the Start page; engine codes like "address-bar" replaced with words |

## Phase 4 — Signature features

| | Feature | Notes |
| --- | --- | --- |
| ✅ | 1. Visual History Map | Every page visited (open tabs, closed tabs, past sessions), grouped by site, joined by the navigations actually made — the engine records where each visit came from. Zoom (wheel, pinch, buttons, keys), pan, select, focus on a page's neighbours, filter, time range, open. Verified in the running app |
| ✅ | 2. Workspaces | Named, coloured sets of tabs; create, switch, rename, recolour, delete; move a tab from its right-click menu. Each keeps its own tabs and last-used tab. Engine invariant I11; saved across restarts. Verified in the running app |
| ✅ | 3. Smart Tab Groups | Group from a tab's right-click menu or the Command Center; name, recolour, collapse and expand from the group's label (double-click renames); add, move between and remove from groups; "Group Tabs by Site" names groups after the site. A link opened from a grouped tab joins its group. Engine invariant I12 (each group one contiguous run in one workspace); saved across restarts. Verified in the running app |
| ✅ | 4. Universal Command Center (⌘K) | Searches open tabs, bookmarks, history, ORBIS pages and actions; opens typed addresses and web searches; keyboard-first. Verified with real key presses |
| ✅ | 5. Session Time Machine | Snapshots every 10 minutes while tabs change, on quit and on demand (⌘K → Save session snapshot); browse them by day, look inside, restore beside the current session or replace it. A replace saves the current session first, so it can be undone; restored tabs get fresh ids, so nothing collides. Verified in the running app |
| ✅ | 6. AI Research Assistant | Claude (`claude-opus-5-5`) through Anthropic's API with the user's own key, billed to them; key kept encrypted by the OS keychain (memory only where there is none). Side panel: summarise the page, ask and follow up, optionally read the other tabs in the workspace; answers cite numbered sources that open their tab; token use shown; rate-limit, bad-key, network and refusal errors explained. Server-side fallbacks on. Nothing sent until asked. Verified in the running app up to Anthropic's reply (a test key was refused as expected); a real answer needs a real key |
| ✅ | 7. Tab Relationship Map | Tracks openers, draws them, switches to a tab on click |
| ✅ | 8. Split View | Two tabs side by side from the toolbar, the sidebar, a tab's menu or ⌘K; drag or arrow-key the divider, swap, close either pane. Each pane keeps its own history; Back, Forward and the address bar act on the pane in use. Verified in the running app |
| ✅ | 9. Browsing Insights | Today / 7 days / 30 days / all, filter by site; visits by day and by hour, busiest hour, browsing sittings. All computed on this device from history. Time-on-site deliberately not tracked |
| ✅ | 10. Focus Mode | ⌘⇧F, the sidebar or ⌘K. Hides the tab strip, sidebar and inspector (each configurable in Settings), runs 25/50/90 minutes or until ended, optionally keeps chosen sites closed; one click to end. Browsing otherwise unchanged. Verified in the running app |

Also built: **Bookmarks** — star in the address bar (⌘D), Bookmarks page with search, rename and
delete, saved across restarts. Verified in the running app.

## Phase 5 — Data persistence and recovery

| | Item | Notes |
| --- | --- | --- |
| ✅ | Browser history | `history.json` |
| ✅ | Bookmarks | `bookmarks.json` |
| ✅ | Workspace configurations | In `session.json` (snapshot version 2); version-1 files migrate into one "Personal" workspace |
| ✅ | Tab group configurations | In `session.json` (snapshot version 3); older files migrate |
| ✅ | Session snapshots | `snapshots.json`, up to 60; automatic ones are dropped before saved ones |
| ✅ | Restore the previous session | |
| ✅ | Application restarts | |
| ✅ | Interrupted writes and corruption | Atomic writes; a damaged file is set aside, not lost |
| 🟡 | Backup and recovery | Damaged files are kept; no user-facing backup |
| ✅ | Clear browsing data | Settings → Clear browsing data: history, cookies and site data, cache, permissions, bookmarks. Verified: cookie and site storage gone, ORBIS settings kept |
| ⬜ | Private browsing | No private window yet |
| 🟡 | No data loss during updates | Data lives outside the app, and open tabs plus a Time Machine snapshot are saved before installing. Upgrading by reinstalling verified (Phase 8); an in-place update could not be run on an unsigned Mac |

## Phase 6 — Quality assurance and testing

| | Item | Notes |
| --- | --- | --- |
| ✅ | Unit tests, navigation integration tests | `tests/unit`, `tests/integration` |
| ✅ | Tab histories, Back/Forward edge cases | |
| ⬜ | All ten signature features | Only the built ones are tested |
| ✅ | Persistence, restart and session recovery | |
| ✅ | Invalid URLs and network failures | |
| 👤 | Websites with different layouts and technologies | Manual pass on your Mac |
| 🟡 | Keyboard shortcuts | ⌘K, ⌘L and ⌘D checked inside a web page with real key presses (Linux); not yet on macOS |
| ⬜ | Large numbers of tabs, long sessions | |
| ⬜ | Memory, CPU, startup time | |
| ⬜ | Window resizing and display scaling | |
| 🟡 | Fix crashes and critical bugs | Quit crash fixed (`dae85e0`) |
| 🟡 | Full test suite before every release | CI runs it on every push; not yet a required gate on releases (no release pipeline yet) |

## Phase 7 — Security and privacy

| | Item | Notes |
| --- | --- | --- |
| 🟡 | Security architecture review | `SECURITY.md`, reviewed 2026-12-04. No outside review |
| ✅ | Web content isolated from app APIs | Website views have no preload or bridge; checked on github.com (`window.orbis`, `require`, `process` all undefined) |
| ✅ | IPC restricted and validated | Every handler answers only the ORBIS interface showing its own document (`ipc-guard.ts`), and every payload is checked |
| ✅ | Sandboxing and web security | Every view sandboxed, the interface included (was `sandbox: false`). Electron fuses harden the packaged app. External links: http(s) only |
| ✅ | Protect stored user data | Files 0600 in a 0700 folder, checked on disk. Cookies encrypted with the keychain (fuse). Damaged copies deleted on clear. Not encrypted against software running as the user; see `SECURITY.md` |
| ✅ | No hard-coded keys or secrets; none in GitHub | Full history searched 2026-12-04. Secret file types gitignored. gitleaks runs in CI |
| ✅ | Secure AI provider key handling | Research Assistant key encrypted with the OS keychain (`safeStorage`), main process only, never sent to the interface or logs; IPC sender-checked. See `SECURITY.md` |
| ✅ | Review third-party dependencies | Four runtime dependencies (React, React DOM, lucide-react, the Anthropic SDK) plus Electron. Dependabot weekly and on advisories |
| 🟡 | Scan for known vulnerabilities | CI fails on high or critical in shipped code (0 found). Build-tool advisories (`tar`, `minimatch` via electron-builder) await upstream support |
| ✅ | Telemetry policy | None: no telemetry, analytics or crash reports. Stated in `PRIVACY.md` and Settings → Privacy |
| ✅ | Consent for data collection | Nothing is collected. The policy commits to asking first if that ever changes |
| 🟡 👤 | Privacy policy, terms of use | `PRIVACY.md`, `TERMS.md`, readable in Settings → Privacy. Drafts awaiting your approval |
| ✅ | How users delete their data | Settings → Clear browsing data, plus full removal steps in `PRIVACY.md` |
| ✅ | Process for urgent security updates | `SECURITY.md` and `RELEASING.md`. Copies with update checks on are offered the fix within six hours |
| ✅ | Website permission prompts | Camera, microphone, location, notifications asked per site and remembered; reset in Settings; USB, serial, clipboard reading, screen capture refused; the ORBIS interface refuses all. macOS usage descriptions added. Verified with a notification request |

## Phase 8 — Installable application

| | Item | Notes |
| --- | --- | --- |
| ✅ | Production build configuration, bundled resources | electron-vite + electron-builder. Interface, preload and main bundled; code sealed in `app.asar` with integrity checking (fuse) |
| ✅ | Separate development and production settings | Production: no developer tools in the interface, no Reload/DevTools menu items, sealed bundle. Development: own data folder `ORBIS Dev` (before, dev and installed builds shared one folder because macOS ignores case) |
| ✅ | No development dependencies in the shipped app | React, React DOM and lucide-react moved to devDependencies (already bundled into the interface). The app bundle went from 32 MB to 19 MB. Only the Anthropic SDK ships in `node_modules` |
| ✅ | Name, identifier, version | `app.orbis.browser`, ORBIS, 0.1.0 |
| ✅ | Application icon | `build/icon.svg` (the ORBIS ring on a dark tile), rendered to `icon.png` and `icon.icns` by `npm run icon`. In the packaged macOS app |
| ✅ | Application metadata | Name, id, version, author, copyright, category, licence, homepage, repository, macOS permission prompts (camera, microphone, location, checked in `Info.plist`) |
| ✅ | Native dependencies | None. ORBIS has no native modules |
| ✅ | Works without Node.js or dev tools | Installed copy launched with no Node.js on the PATH |
| ✅ | Storage set up on a clean install | First launch: empty tab, no failures. Files created `0600`. Tabs, history and bookmark restored after quit and relaunch |
| ✅ | Platform installers | macOS Apple Silicon and Intel `.dmg` built here. Windows `.exe` (NSIS) and Linux `.AppImage` and `.deb` built by `.github/workflows/release.yml` on a version tag, attached to a draft release |
| 🟡 👤 | Install and launch on a clean device | Simulated here: installed from the DMG into a separate folder, empty profile, no Node.js. A truly clean Mac, or a new macOS user account, needs you. Windows and Linux installers not yet test-installed |
| ✅ | Uninstall | Removing the app leaves no process. Data is kept, as macOS apps do; removal steps in `INSTALL.md`. The Windows installer keeps data on uninstall |
| ✅ | Upgrade from an older release | A real pre-Workspaces build (`db59f1d`) used, then the current build installed over its data. This found and fixed a bug that discarded open tabs from version-1 files. Now all tabs, Back history, bookmarks and history carry over. Real old file kept as a test fixture |

### Platforms

| | Item | Notes |
| --- | --- | --- |
| ✅ | macOS `.dmg` | Apple Silicon and Intel. Both installed from their DMGs and launched: Apple Silicon natively, Intel through Rosetta (binary confirmed `x86_64`) |
| ✅ | Hardened runtime and entitlements | Required for notarization. On in every build; `signing/entitlements.mac.plist` (JIT, camera, microphone, location, library validation for ad-hoc builds). Hardened build launches |
| ✅ | Signing and notarization pipeline | `npm run dist:mac` signs with a Developer ID and notarizes when available, otherwise ad-hoc signs and says so. The release workflow does the same from repository secrets. Steps in `INSTALL.md` → For maintainers |
| 👤 | macOS signing and notarisation (the certificate) | Needs an Apple Developer Program membership and a Developer ID Application certificate; only the account holder can get these. Everything else is ready. Until then Gatekeeper rejects the app (checked with `spctl`) and `INSTALL.md` explains Open Anyway |
| 🟡 | Windows `.exe` installer | Configured and built on GitHub Actions; not yet installed on a Windows machine |
| 👤 | Windows signing | Needs a code-signing certificate |
| 🟡 | Linux `.AppImage` / `.deb` | Configured and built on GitHub Actions; not yet installed on a Linux machine |

## Phase 9 — Automatic updates

| | Item | Notes |
| --- | --- | --- |
| ✅ | Versioning | SemVer, `v` tags, betas as `X.Y.Z-beta.N`; `RELEASING.md` |
| ✅ | Release channels | Stable and Beta, chosen in Settings → Updates; never downgrades |
| ✅ 👤 | Distribution | Release workflow drafts releases in the public `orbis-releases` repository. You create that repository and the `RELEASES_TOKEN` secret |
| ✅ | Check, notify, release notes | Asked once on first launch; checks at most every 6 hours; bar under the toolbar with What's new; notes from `CHANGELOG.md` |
| ✅ | Download and verify | SHA-512 against the manifest. Verified: a tampered checksum is refused |
| 🟡 👤 | Install in place | Windows (NSIS) and Linux AppImage by electron-updater; not yet run on those systems. macOS needs a Developer ID build: until then ORBIS opens the release page. Verified that macOS refuses a differently signed update |
| ✅ | Failed updates | Network, checksum and signature failures each shown in words with Try again; the running copy is untouched. Verified for all three |
| ✅ | Version shown | Settings → Updates |
| 🟡 | Updating from earlier releases | 0.1.0 → 0.1.1 tested with a local feed up to the install step. Saved data from older builds migrates (Phase 8 upgrade test) |

## Phase 10 — Website and download page

| | Item | Notes |
| --- | --- | --- |
| 👤 | Domain | Served at `darshith2527-sketch.github.io/orbis-releases` for now. Buying a domain is yours; then set the `SITE_DOMAIN` variable (RELEASING.md → The website) |
| ✅ 👤 | Hosting | GitHub Pages on `orbis-releases`, published by `.github/workflows/site.yml`. You create the repository and turn Pages on |
| ✅ | Landing page, what ORBIS is, signature features | `site/index.html` |
| ✅ | Genuine screenshots | Four, taken from the packaged app with real pages (`site/assets/`) |
| ✅ | Download section, OS detection, correct installer | Reads the latest release from GitHub; picks macOS, Windows or Linux, and the Mac chip where the browser reports it |
| ✅ | Version, release date, file size | From the release, plus each file's SHA-256 where GitHub provides it |
| ✅ | Requirements, installation, troubleshooting | On the page; full guide generated from `INSTALL.md` |
| ✅ | Privacy policy and terms | Generated from `PRIVACY.md` and `TERMS.md` |
| ✅ | Contact and bug reports | Issues and private security reports on `orbis-releases`, since the source repository is private |
| ✅ | Responsive | Checked at 375 px and desktop widths |
| 🟡 | Every download link verified | `scripts/check-site.mjs` checks links, anchors and each installer's size, before publishing and daily. Internal links pass; the GitHub links wait for `orbis-releases` to exist and have a release |

## Phase 11 — Public release

| | Item | Notes |
| --- | --- | --- |
| 👤 | Public GitHub repositories | Create the public `orbis-releases` (installers, website, issues), and flip this source repository to public when ready (MIT, `LICENSE`). Both are account actions; see RELEASING.md → One-time setup |
| ✅ | Clean repository, no secrets | Full history scanned on 2026-12-04 for API keys, tokens, private keys and `.env` files: none. CI also runs a secret scan on every push. Stale working note `HANDOFF.md` removed |
| ✅ | README | Opens with what ORBIS is, what it does, download, feedback; developer material follows |
| ✅ | Installation and usage docs | `INSTALL.md`: install per system, checking a download, using ORBIS, updating, uninstalling, troubleshooting. Also the website's install page |
| 👤 | Release tag | `v0.1.0` ready: version, notes (`CHANGELOG.md` → 0.1.0) and workflow are in place. Tag once `orbis-releases` and `RELEASES_TOKEN` exist, so the run can draft the release |
| ✅ | Release builds for every platform | The Release workflow builds macOS (Apple Silicon and Intel), Windows and Linux (AppImage, .deb). Verified by a full run: all three succeed |
| 🟡 👤 | Upload to the release page | The workflow drafts the release in `orbis-releases` with every file; needs `RELEASES_TOKEN`. Publishing the draft is a click |
| ✅ | Download integrity | Each release gets `SHA256SUMS.txt`; update manifests carry SHA-512, which ORBIS checks before installing. Verified: the Linux manifest's SHA-512 matches the files, and `sha256sum --check` passes. How to check by hand: INSTALL.md |
| ✅ | Test each installer | Each platform's job installs its own installer the way a user would (dmg copy, silent NSIS install, AppImage, `apt install` of the .deb), starts it, opens a page and checks the engine (`scripts/smoke-test.mjs`); no draft unless all pass. Verified in CI on all three, and by hand here for the AppImage and the .deb (install, run, uninstall) |
| ✅ | Release notes | `CHANGELOG.md` → 0.1.0, copied to the release and shown in ORBIS's update bar |
| 🟡 👤 | Website download links | The site reads the latest release; goes live with `orbis-releases` and Pages. The daily link check fails until then, as expected |
| 👤 | Announce | Draft posts written (short, and a Show HN / Reddit / LinkedIn version). Posting is yours |
| ✅ | Collect feedback | Help → Report a Problem / Suggest a Feature, and Settings → Help and feedback: a pre-filled GitHub issue in the user's browser. Issue forms in `.github/ISSUE_TEMPLATE` (copy them to `orbis-releases` too) |
| ✅ | Monitor crashes and issues | No telemetry, as promised: processes that stop unexpectedly are noted on the user's computer (`problems.json`, no addresses) and included in a report only if they send one. The ORBIS window reloads itself if it crashes. Watch issues on `orbis-releases` |

## Phase 12 — After launch

| | Item | Notes |
| --- | --- | --- |
| ✅ | Bug-report and feature-request workflows (GitHub issue templates) | `.github/ISSUE_TEMPLATE`; in-app Report a Problem |
| ⬜ | Crash reports, performance and security monitoring | Opt-in only, to keep the no-collection promise |
| ⬜ | Regular releases, OS compatibility, Electron updates, docs, changelog, breaking-change notes, rollback plan | |

---

## Public launch readiness — 4/10

| | Condition |
| --- | --- |
| 🟡 | A stranger can download ORBIS (site built; goes live once orbis-releases exists) |
| 🟡 | A stranger can install it (unsigned: macOS warns) |
| ✅ | A stranger can launch it (installers tested on macOS, Windows and Linux in CI) |
| ✅ | A stranger can browse (smoke test opens and records a page on every installed build) |
| 🟡 | Data persists as documented |
| ✅ | Signature features work, none fake |
| 🟡 | Security reviewed |
| 🟡 | Updates work (in-place on macOS needs signing) |
| ✅ | Support exists (issues, in-app reports, install guide) |
| ⬜ | Release verified |

## MVP and 1.0 scope (decided)

See `PRODUCT.md`: the MVP, what is essential for 1.0, and what waits for 1.1.

## Build order from here

1. Tab Groups
2. Session Time Machine snapshots; Insights date ranges
3. Linux and Windows installers (CI already builds the app on all three)
4. ~~Update notice (unsigned macOS) and auto-update on Windows and Linux~~ Done (Phase 9)
5. Split View, Focus Mode, AI Research Assistant
6. Website and release

# ORBIS — security

A browser renders code written by strangers. That makes security a core requirement, not a
finishing task.

## Reporting a vulnerability

Report it privately through GitHub at
https://github.com/darshith2527-sketch/orbis-releases/security/advisories/new (the public releases
repository's **Security** tab → **Report a vulnerability**). Please don't open a public issue for a security
problem.

What to expect:

| | Target |
| --- | --- |
| Acknowledgement | within 3 days |
| Assessment and severity | within 7 days |
| Fix released, critical or high (for example a website reaching ORBIS's APIs, or reading local files) | within 7 days of confirmation |
| Fix released, medium or low | in the next regular release |

Only the latest release gets security fixes.

## Urgent security updates

A fix reaches users as a new release, which ORBIS offers through its update check (see
"Automatic updates" below). The process:

1. **Find out.** Dependabot (`.github/dependabot.yml`) opens a pull request as soon as an advisory
   affects a dependency. CI (`.github/workflows/ci.yml`, job *Dependency audit and secret scan*)
   fails on any known high or critical vulnerability in what ships inside the app. Private reports
   arrive as above. Electron publishes security fixes for its three latest major versions; ORBIS
   stays on one of them.
2. **Fix** on a branch. Typecheck, the full test suite and the build must pass, and the fix is
   checked in the running app.
3. **Release.** Follow `RELEASING.md`: raise the PATCH version, add a CHANGELOG entry that says it
   is a security fix, tag, and publish the draft release the workflow creates.
4. **Tell users.** Copies with update checks on see the release within six hours and are offered
   it. Pin the release. Once the advisory is safe to make public, publish it through GitHub
   security advisories.

**Gap:** people who answered No to update checks learn about a fix only from GitHub.

## Automatic updates

Built on electron-updater (`src/main/updates.ts`).

- **Consent.** No request until the user says yes on first launch; Check now works by hand.
- **Source.** Releases come only from the public repository `darshith2527-sketch/orbis-releases`
  over HTTPS. The address is fixed in the app at build time (`app-update.yml`). Publishing there
  needs a token held only as the `RELEASES_TOKEN` GitHub secret, and every release is a draft
  until the maintainer publishes it.
- **Integrity.** Each download is checked against the SHA-512 in the release manifest and
  discarded if it differs. Verified: a manifest with a wrong checksum was refused.
- **Authenticity.** On macOS, Apple's updater installs only an app signed by the same Developer ID
  as the running one; verified that it refuses a differently signed build. On Windows, a signed
  build also checks the publisher. Until releases are signed, authenticity rests on HTTPS and
  control of the releases repository.
- **No in-place update without a signature on macOS.** Unsigned Mac builds are told about the
  update and sent to the release page.
- **Failures** change nothing: the running copy stays, and the user sees what happened.
- **No downgrades.** `allowDowngrade` is off on every channel.
- **Test hook.** `ORBIS_UPDATE_FEED` points the updater at a local folder, for testing. Only
  `http://127.0.0.1`, `localhost` or `[::1]` addresses are accepted, so it cannot be used to
  redirect updates to another machine.

## Electron configuration

Every view is sandboxed, both website views and the ORBIS interface itself.

Website views (`src/main/browser/view-manager.ts`):

```ts
nodeIntegration: false        // no require() in a page
contextIsolation: true        // page JS cannot reach preload internals
sandbox: true                 // OS-level renderer sandbox
webSecurity: true             // same-origin policy enforced
allowRunningInsecureContent: false
experimentalFeatures: false
```

None of these may be relaxed to make a feature easier. A browser that renders arbitrary sites with
node integration enabled is a remote code execution hole.

Website views have no preload, so a page has no bridge to ORBIS at all. This was checked in the
running app: on github.com, `window.orbis`, `require` and `process` are all undefined.

The ORBIS interface view runs with `contextIsolation: true`, `nodeIntegration: false` and
`sandbox: true`. Its preload uses only `contextBridge` and `ipcRenderer`, which a sandboxed preload
still has. It exposes a fixed list of named functions (`src/preload/index.ts`). In the running app,
`require` and `process` are undefined in the interface.

ORBIS's own scripts that inspect a page run in an isolated world, apart from the page's scripts.
One example is the check that decides whether Backspace means Back. A page therefore cannot fake
their answers.

### Packaged-app hardening (Electron fuses)

Set in `package.json` → `build.electronFuses` and applied when the app is packaged:

| Fuse | Setting | Why |
| --- | --- | --- |
| `runAsNode` | off | the app binary cannot be used as a plain Node.js runtime |
| `enableNodeOptionsEnvironmentVariable` | off | `NODE_OPTIONS` cannot inject code |
| `enableNodeCliInspectArguments` | off | `--inspect` cannot attach a debugger to the main process |
| `enableCookieEncryption` | on | website cookies are encrypted with a key in the system keychain |
| `enableEmbeddedAsarIntegrityValidation` | on | the app's code bundle is checked against its recorded hash |
| `onlyLoadAppFromAsar` | on | code is loaded only from that checked bundle |

**Hardened runtime** is on for every macOS build; notarization requires it. The entitlements
(`signing/entitlements.mac.plist`) are only what a Chromium browser needs: JIT for V8, camera,
microphone and location (each still asked per site), and library validation off so ad-hoc signed
builds can load Electron's frameworks.

`grantFileProtocolExtraPrivileges` is left at its default. Turning it off stopped the interface
loading from the bundle (`ERR_FILE_NOT_FOUND`).

Cookie encryption uses a key in the macOS keychain. The build is only ad-hoc signed, so macOS may
ask once after each new build whether ORBIS may use that key.

## IPC boundary

**Who may call.** Every handler is registered through one wrapper, `handle()` in
`src/main/index.ts`. It answers only the ORBIS interface view, and only while that view shows
ORBIS's own document: the bundled `index.html`, or the dev server in development
(`src/main/ipc-guard.ts`, unit-tested). Anything else is refused and logged.

**What may be sent.** Every payload is validated in the main process before it reaches the engine
(`src/shared/ipc.ts`):

- tab ids must match `/^tab-\d{1,9}$/` — rejects path traversal, prototype keys and length abuse
- shortcuts from web pages: only the fixed keys in `src/shared/shortcuts.ts` are taken from a page,
  and only with Cmd/Ctrl and no other modifier; the page cannot send anything else this way
- website permissions: every request from a page goes through `PermissionGate`
  (`src/main/browser/permissions.ts`). Camera, microphone, location and notifications are asked for
  per origin; a fixed list of harmless features is allowed; everything else is refused. The ORBIS
  interface's own session refuses all requests. Without a handler Electron would grant everything.
- websites use their own session (`persist:web`), so no page shares storage with the interface
- bookmark ids must match `/^bm-\d{1,9}$/`; bookmarked addresses must be http(s)
- URLs must be a non-empty string of at most 2048 characters
- view bounds must be four finite, non-negative, bounded numbers

The renderer is code we wrote, but the boundary is the one place a compromised renderer could reach
the engine, so it is checked rather than assumed. A refusal returns a value; nothing throws across
IPC.

## Navigation controls

- `setWindowOpenHandler` on every website view denies the popup and opens a *managed ORBIS tab*
  instead, with the opener recorded.
- `setWindowOpenHandler` on the chrome view sends external links to the user's real browser, but
  only http(s) ones. `file:`, `smb:` and custom app schemes are refused.
- `will-navigate` on the chrome view blocks any attempt to navigate our own UI away.
- `will-attach-webview` is denied process-wide, so no `<webview>` can be introduced later.
- A CSP meta tag on the renderer document restricts it to its own origin.

## URL validation

`src/main/engine/url.ts` refuses, before anything is stored or loaded:

- empty or whitespace-only input, and any input containing internal whitespace
- `javascript:`, `data:`, `file:`, `about:`, `blob:`, `mailto:`, `ftp:`, `ws:`, `view-source:` and
  friends — an explicit denylist, checked before parsing
- any URL carrying embedded credentials (`https://user:pass@host`), which is a phishing shape
- anything that is not `http:` or `https:` after parsing
- hostnames that are undotted, or start or end with a dot

A bare host is treated as `https://`. Note the trap this avoids: a naive scheme regex matches
`localhost:3000` as scheme `localhost:`. The regex here requires `//`.

## Stored data

ORBIS's own files (`session.json`, `history.json`, `bookmarks.json`, `permissions.json`) are
written atomically, with mode `0600` in a folder with mode `0700`, so other accounts on the computer
cannot read them (`src/main/persistence/private-file.ts`). This was checked in the running app:
`drwx------` for the folder and `-rw-------` for the files.

An unreadable file is kept aside as `<file>.corrupt-<time>` rather than lost. Clearing that data in
Settings deletes those copies too, so a "clear" really clears.

These files are not encrypted against software running as the same user, which is the same as
other browsers' history. Encrypting them with the keychain (`safeStorage`) is held back while
builds are ad-hoc signed: the signature changes with every build, which can lock a user out of
their own data.

## Secrets

- The repository holds no keys, tokens or passwords. The full git history was searched on
  2026-12-04 and nothing was found.
- `.gitignore` excludes `.env*` (except `.env.example`), `*.pem`, `*.key`, `*.p12`, `*.p8`,
  provisioning profiles and `credentials*.json`.
- CI runs gitleaks over the full history on every push.
- Signing and notarization credentials (`APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`,
  `APPLE_TEAM_ID`) are read from the environment at build time, never from a file in the
  repository.

## AI provider keys

The Research Assistant (`src/main/assistant.ts`) uses the user's own Anthropic API key:

- The key is entered in Settings and sent once, over IPC, to the main process. Like every other
  channel, that IPC answers only the ORBIS interface.
- It is stored encrypted with `safeStorage`, which uses the OS keychain, in `assistant-key.bin`
  (mode `0600`). Where no keychain encryption is available it is held in memory only, never
  written in plain text.
- It is never sent back to the interface. The interface gets only whether a key is set and how it
  is stored. It is never written to the action log or the console.
- Requests to Anthropic are made from the main process. Page text is read in an isolated world.
  Website views never see the key.
- Nothing is sent until the user asks. The panel says what will be sent and lists every source.

Caveat: builds are ad-hoc signed, so after installing a new build macOS may ask whether ORBIS may
use its keychain entry. If access is refused, the key cannot be read and has to be entered again.

## Dependencies

- Runtime (shipped inside the app): `react`, `react-dom`, `lucide-react`, `@anthropic-ai/sdk`,
  plus Electron itself.
  `npm audit --omit=dev` finds 0 vulnerabilities (2026-12-04).
- Build tools only: `npm audit` reports `tar` (high) and `minimatch` (moderate). Both are pulled in
  by `electron-builder` while packaging. They are not part of the app and are not reachable from
  it. The fixes are major-version bumps that `electron-builder` does not support yet. Dependabot
  will offer them when it does; until then they are reported in CI without failing the build.

## Privacy

- See `PRIVACY.md` for the full policy, and `TERMS.md`. Both are also shown in Settings.
- Open tabs, history, bookmarks and site permissions are saved on this computer only. Nothing is
  transmitted to the developers or anyone else.
- No telemetry, no analytics, no network calls of our own.
- The action log stores URLs — which are sensitive — but only in memory, and it records no page
  contents. Log details are summaries (four scalars per side), never full state snapshots.
- The Research Assistant sends page text and the question to Anthropic, only when the user asks.

## Known limitations

- **No password manager**, deliberately and permanently. Implementing one responsibly is a project
  of its own.
- No tracker blocking and no private browsing. These are backlog, and the app does not claim
  otherwise.
- Not notarized by Apple, and ad-hoc signed only (see README).
- Not security-audited. This is a hackathon prototype with sound defaults, not a hardened browser.

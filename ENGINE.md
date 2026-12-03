# ORBIS — browser engine: choice and what it commits us to

## The choice

ORBIS renders web pages with **Chromium, through Electron 45** (Chromium 156). ORBIS does not
write a rendering engine. It owns what sits around one: the navigation-history engine
(`src/main/engine`), tabs, the interface, storage, permissions and security policy.

Alternatives considered:

| Option | Why not, for now |
| --- | --- |
| Electron (chosen) | — One codebase for macOS, Windows and Linux; the same Chromium as Chrome, so sites work; the TypeScript/React stack the project already uses. |
| Chromium fork (as Brave, Arc, Edge) | Full control, but a multi-hour build, a team-sized merge burden every 4 weeks, and far beyond this project's means. |
| System web views (WKWebView / WebView2 / WebKitGTK via Tauri) | Smaller app, but three different engines that behave differently, and much less control over tabs, sessions and permissions. |
| CEF | Like Electron's engine without Electron's app layer; would mean writing that layer ourselves in C++. |

## Licensing

| Component | Licence | What it means for ORBIS |
| --- | --- | --- |
| Electron | MIT | Free to use and ship, commercially too. Keep the licence notice. |
| Chromium | BSD-3-Clause, plus many third-party components under their own licences (LGPL, MPL, Apache and others) | Ship the notices. Electron provides them: `LICENSE` and `LICENSES.chromium.html` sit next to the Electron binary and electron-builder packages them into the app. **Do not delete them from a build.** |
| FFmpeg (inside Electron) | LGPL | Electron ships it as a separate shared library, which is what the LGPL asks for. Don't link it statically. |
| H.264 / AAC video and audio | Patent-encumbered codecs | Electron's media library plays them. In some countries, distributing a product that decodes them can require a patent licence. Get advice before a commercial release. |
| ORBIS's own code | **MIT** (`LICENSE`) | Open source: anyone may use, change and redistribute it, commercially too, as long as the copyright notice stays. Chromium's and Electron's notices still ship alongside it. |

## Distribution

- **Size:** about 100 MB installed per platform, almost all of it Chromium. Every Electron app
  pays this.
- **macOS:** builds with electron-builder (`npm run dist:mac`). For strangers to open it without a
  warning, it must be **signed and notarised**, which needs an Apple Developer account (paid
  yearly). **Decided: not for now.** Unsigned builds work; on first open the user right-clicks →
  Open (or allows it in System Settings → Privacy & Security). The camera, microphone and location usage descriptions are already in the app's
  `Info.plist`.
- **Windows:** a code-signing certificate is needed, or SmartScreen warns on every download.
- **Linux:** AppImage or .deb; no signing needed.
- **Video DRM is missing.** Stock Electron has no Widevine, so Netflix, Disney+, Spotify's web
  player and similar sites will not play protected media. Fixing that needs castLabs' Electron
  build plus a Widevine licence agreement with Google. Until then, `Known limitations` in
  `README.md` should say so.
- **Sites that check for embedded browsers.** Electron's default user agent names Electron, and
  Google sign-in refuses such browsers. ORBIS sends websites the plain Chrome user agent for its
  Chromium version (`src/main/browser/user-agent.ts`), as other Chromium-based browsers do. Google
  can still detect embedded browsers in other ways; test sign-in on every Electron upgrade.

## Updates

A browser is the most-attacked program on a computer. Shipping it means shipping its security
fixes.

- **Electron's release schedule:** a new major version every 8 weeks, following Chromium. Only the
  **latest three majors** get security fixes, so ORBIS must move to a new major at least every
  ~6 months, and sooner is better.
- **Security fixes arrive as Electron minor and patch releases**, often within days of Chrome's.
  A Chromium security fix only reaches ORBIS users after ORBIS ships a new build, so ORBIS needs
  a way to update before a public release. Fully automatic updates (`electron-updater`, from
  GitHub Releases) work on Windows and Linux, but **on macOS they need a signed app**. While ORBIS
  is unsigned, the macOS plan is an in-app notice ("ORBIS 0.2 is available") that opens the
  download page, checked against GitHub Releases.
- **Watch:** Electron's releases page and security advisories (github.com/electron/electron), and
  Chrome's stable-channel release notes.

## Maintenance: what each Electron upgrade costs

1. Read Electron's breaking-changes notes for the new major.
2. Bump `electron` in `package.json`, `npm install`, then `npm run typecheck` and `npm test`.
3. Walk the manual checks in `IMPLEMENTATION_STATUS.md` in the packaged app: navigation and Back
   chains, tabs, permission prompts, crash recovery, Google sign-in.
4. Ship through auto-update.

Two things deliberately keep this cheap. First, ORBIS's history model lives in its own engine and
never reads Chromium's internal history, so Chromium changes to navigation cannot silently change
ORBIS's Back/Forward. Second, web pages run with Electron's strict defaults (sandbox, context
isolation, no Node), checked in `SECURITY.md`, so an upgrade does not loosen them.

## Not provided by Electron, that Chrome users take for granted

| Missing | Status in ORBIS |
| --- | --- |
| Safe Browsing (phishing and malware warnings) | Not present. Would need Google's Safe Browsing API and its terms, or another list. |
| Extensions | Electron supports only a small part of the Chrome extension API. Not offered. |
| Password manager, autofill | Not present. |
| Sync across devices | Not present. |
| Print preview, PDF viewer details, spell-check UI | Partly from Chromium; not yet reviewed in ORBIS. |

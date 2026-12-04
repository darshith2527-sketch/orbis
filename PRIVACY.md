# ORBIS Privacy Policy

Draft for the owner's approval. Last updated 4 December 2026.

## In short

ORBIS keeps what you do on your own computer. It has no account, no telemetry, no analytics and no crash reporting. ORBIS sends nothing about you to its developers. On its own, it sends only two things: a question you choose to ask the Research Assistant, which goes to Anthropic, and, if you allow it, a check for new versions of ORBIS, which goes to GitHub.

## What ORBIS collects

Nothing. The developers of ORBIS receive no data from the app: not your history, not your searches, not how you use the app, not when it crashes.

## What leaves your computer

Only what any browser has to send:

- **The websites you visit.** Opening a page sends a request to that site, as in any browser. What that site does with your visit is governed by its own privacy policy, not this one.
- **Your searches.** Typing something that is not a web address searches Google. The search goes to Google under Google's privacy policy.
- **Research Assistant questions, only when you ask one.** See AI features below.
- **Update checks, only if you allow them.** See Updates below.
- **Spell-check dictionaries.** On Windows and Linux, the Chromium engine inside ORBIS may download spell-check dictionaries. On macOS it uses the system spell-checker.

Apart from these, ORBIS makes no network requests of its own.

## What ORBIS stores on your computer

ORBIS saves these in its data folder so they survive a restart:

| What | File |
| --- | --- |
| Open tabs and each tab's Back and Forward | `session.json` |
| Browsing history | `history.json` |
| Bookmarks | `bookmarks.json` |
| Your Allow and Block choices for camera, microphone, location and notifications | `permissions.json` |
| Session Time Machine snapshots of your open tabs | `snapshots.json` |
| Your Anthropic API key, if you entered one, encrypted with your system keychain | `assistant-key.bin` |
| Your update choices (automatic checks yes or no, Stable or Beta) and when ORBIS last checked | `updates.json` |
| When a page or part of ORBIS stopped unexpectedly, and Chromium's reason, with no web addresses (up to 50, for 90 days) | `problems.json` |
| Cookies, site storage and cache, kept by the Chromium engine for the websites you visit | `Partitions/web` |

On a Mac, the data folder is `~/Library/Application Support/ORBIS`.

**How it is protected:**

- ORBIS's own files can be read only by your user account. Other accounts on the same computer cannot read them.
- Chromium encrypts website cookies with a key kept in your system keychain.
- Websites cannot read any of these files.
- Like every browser's history, the files are not encrypted against software that runs as you. Keep your computer's login and disk encryption (FileVault on a Mac) turned on.

The engine's action log, shown in the engine inspector, is kept in memory only and is gone when you quit.

A downloaded update waits in a cache folder outside the data folder until it is installed: on a Mac, `~/Library/Caches/orbis-updater` and `~/Library/Caches/app.orbis.browser.ShipIt`. It contains only the ORBIS installer, nothing of yours.

## Deleting your data

- **Some or all of it:** Settings → Clear browsing data. Choose any combination of history, cookies and site data, cached files, site permissions and bookmarks. Clearing history also deletes any damaged copies of the history file that ORBIS set aside.
- **Your API key:** Settings → Research Assistant → remove the key.
- **Snapshots:** delete them on the Session Time Machine page.
- **Everything:** quit ORBIS and delete its data folder (above). Deleting the app does not delete this folder.

## Cookies and website tracking

Websites you visit may set cookies and track you as they would in any browser. ORBIS does not yet block trackers. It keeps website storage separate from the ORBIS interface, and websites cannot reach ORBIS's own data.

## Website permissions

A website must ask before it can use your camera, microphone, location or notifications, and ORBIS remembers your answer for that site. You can review and reset these choices in Settings → Site permissions. Access to USB devices, serial ports, the clipboard and screen capture is refused.

## AI features

The Research Assistant answers questions about the pages you have open, using Claude through Anthropic's API.

- **Off until you set it up.** It does nothing until you enter your own Anthropic API key in Settings.
- **Nothing is sent until you ask.** When you ask a question or ask for a summary, ORBIS sends Anthropic your question and the text of the current page. It also sends the text of your other open tabs in this workspace, but only if you turn that on. Each page's text is limited in length. Earlier questions and answers in the same conversation go with a follow-up. The panel says what will be sent before you ask, and lists every page that was sent under the answer.
- **Who receives it.** Anthropic processes your request under its own commercial terms and privacy policy, using your API key. ORBIS's developers never see it.
- **Your key.** It is encrypted with your system keychain and stored in `assistant-key.bin`. It is never shown again in full, never given to websites, and never written to logs. If your system offers no keychain encryption, the key is kept in memory only and forgotten when you quit. Remove it at any time in Settings.
- **Conversations** are kept in memory only and are gone when you quit.

## Updates

On first launch, ORBIS asks once whether it may check for new versions automatically. Until you answer yes, it makes no update request.

- **What a check sends.** A request to GitHub for the latest release's manifest, a small file listing the version and its download files. The request carries no identifier and nothing about you or your browsing. GitHub receives your IP address and the usual request details, as any website does, and handles them under GitHub's privacy statement.
- **How often.** With automatic checks on, at most every six hours while ORBIS is open. **Check now** in Settings → Updates checks once, whether or not automatic checks are on.
- **Downloads.** An update is downloaded from GitHub only when you click Download, and installed only when you restart.
- **Changing your mind.** Turn automatic checks off in Settings → Updates at any time.

## Children

ORBIS collects no data from anyone, including children.

## Changes to this policy

Changes are published with the app's source code. If a version of ORBIS ever starts collecting data, it will ask for your consent first and this policy will say so before it ships.

## Contact

## Problem reports

ORBIS has no crash reporting: nothing is sent when something goes wrong. It notes on your computer when a page or part of ORBIS stopped unexpectedly (the time, which kind of process, and Chromium's reason, never a web address), and lists these in Settings → Help and feedback, where you can clear them.

**Report a problem** (in Settings or the Help menu) opens a new GitHub issue in your own web browser, filled in with your ORBIS version, your system and those notes. You can read and change everything before submitting, and nothing is sent unless you submit it. Issues on GitHub are public.

Ask a privacy question by opening an issue at https://github.com/darshith2527-sketch/orbis-releases/issues. To report a security problem privately, use https://github.com/darshith2527-sketch/orbis-releases/security/advisories/new.

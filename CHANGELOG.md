# Changelog

Every release of ORBIS, newest first. The section for a version is its release note: the release
workflow copies it to the GitHub release, and ORBIS shows it under "What's new" when it offers
the update. Versions follow [Semantic Versioning](https://semver.org); see RELEASING.md.

## [Unreleased]

## [0.1.0] - 2026-12-04

The first public release.

### Browsing

- Tabs with their own Back and Forward history, kept by ORBIS's navigation engine and checked
  after every action. Back from a tab's first page returns to the Start page or the tab that
  opened it.
- Address changes inside a page (search filters, players, single-page apps) no longer pile up
  as extra Back steps. Opening the page a tab already shows reloads it.
- Bookmarks, browsing history, and tabs that come back after a restart.
- Workspaces, tab groups, split view, the Visual History Map, Focus Mode and the Session Time
  Machine.
- The Command Center and keyboard shortcuts that also work inside web pages. Backspace goes Back.

### Research Assistant

- Ask Claude about the pages you have open, with your own Anthropic API key, stored encrypted.

### Privacy and security

- No telemetry. Every view sandboxed; the interface only answers itself.
- Sites ask before using the camera, microphone, location or notifications.
- Saved files readable only by your account. Clear browsing data from Settings.

### Updates

- ORBIS asks once whether to check for updates. With your yes, it checks GitHub a few times a
  day, tells you when a new version is out, and shows what changed.
- Downloads are checked against the release's SHA-512 checksum before anything is installed.
  A failed download or install leaves your copy as it was.
- Stable and Beta channels, in Settings → Updates, which also shows the version you have.
- On macOS, updating in place needs a Developer ID-signed build. Until releases are signed,
  ORBIS tells you about the update and opens its download page.

### Help and feedback

- Help → Report a Problem opens a GitHub issue in your browser with your version and system
  filled in. Nothing is sent unless you submit it.
- When a page or part of ORBIS stops unexpectedly, ORBIS notes when and why on your computer, with
  no web addresses, so a report can include it. Listed in Settings → Help and feedback.

### Known limitations

- Releases are not yet signed with an Apple Developer ID or a Windows code-signing certificate, so
  macOS and Windows warn the first time you open ORBIS. INSTALL.md explains the one-time step.
- Video sites that need DRM (Netflix, Disney+ and similar) don't play.
- Dark theme only. No private windows, extensions, password manager or sync yet.

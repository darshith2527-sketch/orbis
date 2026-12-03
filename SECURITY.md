# ORBIS — security

A browser renders code written by strangers. That makes security a core requirement, not a
finishing task.

## Electron configuration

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

The ORBIS chrome view runs with `contextIsolation: true` and `nodeIntegration: false`. It has
`sandbox: false` only because its preload needs `ipcRenderer`; the surface that preload exposes is
a fixed list of named functions (`src/preload/index.ts`).

## IPC boundary

Every payload is validated in the main process before it reaches the engine (`src/shared/ipc.ts`):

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
- `setWindowOpenHandler` on the chrome view sends external URLs to the user's real browser.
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

## Privacy

- All state is local and in memory. Nothing is transmitted anywhere.
- No telemetry, no analytics, no network calls of our own.
- The action log stores URLs — which are sensitive — but only in memory, and it records no page
  contents. Log details are summaries (four scalars per side), never full state snapshots.
- No AI integration in this release, so no page content leaves the machine.

## Known limitations

- **No password manager**, deliberately and permanently. Implementing one responsibly is a project
  of its own.
- No tracker blocking, no per-site permission management, no private browsing. These are backlog,
  and the app does not claim otherwise.
- Not security-audited. This is a hackathon prototype with sound defaults, not a hardened browser.

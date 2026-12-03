# ORBIS — architecture

## Three environments

| | Runs | Trusts | Holds |
| --- | --- | --- | --- |
| **Main** | Node, full privileges | itself only | the engine, the window, all Chromium views, IPC handlers |
| **Preload** | isolated context on the chrome renderer | nothing | nine named functions bridging to main |
| **Renderer** | Chromium, sandboxed-ish, our code | main | the React UI; mirrors state, holds none |
| **Tab views** | Chromium, fully sandboxed | nothing | arbitrary websites, one `WebContentsView` each |

The ORBIS chrome and the websites are **separate `WebContentsView`s** composited into one
`BaseWindow`. A website therefore never shares a renderer process with our application UI.

## The action envelope

Every state change goes through `BrowserEngine.dispatch`. There is no other call site, which is why
"log every action" and "validate after every action" are structural guarantees rather than things a
handler has to remember:

```
snapshot the current state
  -> run the pure handler            -> ok(newState) | refused(reason)
  -> validate the candidate state    -> { ok, failures[] }
  -> append one log record           (before, after, outcome, reason, verdict)
  -> commit, or roll back on failure
  -> broadcast to the renderer
```

Handlers are pure — `(state, params) => ActionResult` — because the validator needs a *candidate*
state to check before it becomes live. If handlers mutated the store directly there would be
nothing to validate against and nothing to roll back to, and "validate after every action" would
degrade into "validate after the damage".

## Data flow for one Back press

```
user clicks Back in the renderer
  -> preload.back()
  -> ipcMain handler
  -> engine.dispatch({ type: 'BACK' })        marker moves; history untouched
  -> intents.expect(tabId, 'load', targetUrl) register the navigation as ours
  -> view.webContents.loadURL(targetUrl)      Chromium navigates
  -> Chromium emits did-navigate
  -> intents.claim(tabId, url) -> matched     recognised as ours; no history change
  -> broadcast new state
  -> renderer re-renders strip, toolbar, history panel, log, badge
```

Had the intent not been registered, that last `did-navigate` would have been read as a fresh
navigation and truncated the forward branch. See `src/main/engine/intents.ts`.

## Source of truth

Four kinds of state exist, and each piece belongs to exactly one:

| State | Owner |
| --- | --- |
| Per-tab history, markers, tab order, active tab, action log | **Our engine** (authoritative) |
| Rendered pixels, cookies, cache, Chromium's internal history | **Chromium** (never read for history questions) |
| Address-bar draft text, panel open/closed | **Renderer** (transient only) |
| Anything persisted | nothing yet — no persistence in this release |

`canGoBack` is answered by our marker, never by `webContents.navigationHistory.canGoBack()`. That is
the line that makes the assignment ours.

## Module boundaries

- `src/shared/` — types and the IPC contract plus its validators. No Electron, no React.
- `src/main/engine/` — pure logic. **No Electron import.** Enforced by convention and proven by the
  test suite running with no display.
- `src/main/browser/` — the only place that touches `WebContentsView`.
- `src/main/index.ts` — lifecycle, window, IPC. Validates every payload before the engine sees it.
- `src/preload/` — the bridge. Nine functions, a fixed channel list.
- `src/renderer/` — pure components; only `App.tsx` has state.

No `utils/`, no barrel files, no folder holding a single file. Nineteen services were proposed in
planning; four exist, because four are what Phase 1 needs.

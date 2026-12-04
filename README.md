# ORBIS

**The web, connected.**

A Chromium-powered desktop browser with its own navigation-history engine. Built for the
*Browser History and Tab Cycle Engine* hackathon problem statement, which asks for Back/Forward,
multiple tabs, independent per-tab histories, correct forward-history replacement, action logging,
and consistency validation after every action.

Chromium renders the web. **ORBIS owns the history.** That division is the point: the assignment is
satisfied by our own data structures, not by delegating to Chromium's internal history.

## Installing

To use ORBIS rather than develop it, download an installer and follow [INSTALL.md](INSTALL.md). It needs no Node.js or developer tools.

The website, with downloads for every platform, is at https://darshith2527-sketch.github.io/orbis-releases/ (source in `site/`; see [RELEASING.md → The website](RELEASING.md#the-website)).

## Requirements

- Node.js 20 or later (developed against Node 22)
- macOS, Windows or Linux

## Running it

```bash
npm install          # first run downloads the Electron binary, ~100 MB
npm run dev          # launches ORBIS
```

Other scripts:

```bash
npm test             # unit and integration tests
npm run typecheck    # strict TypeScript across main, preload and renderer
npm run build        # production build into out/
npm run dist:mac     # macOS .dmg for Apple Silicon and Intel into dist/
```

`dist:mac` signs with your Developer ID certificate and notarizes with Apple when both are
available. Without them it falls back to an ad-hoc signature and says so. How to set that up:
[INSTALL.md → For maintainers](INSTALL.md#for-maintainers-signing-and-notarizing-the-macos-build).
`npm run icon` regenerates the app icon from `build/icon.svg`.

## Environments

| | Development | Testing | Production |
| --- | --- | --- | --- |
| Command | `npm run dev` | `npm test`, `npm run typecheck` | `npm run build`, `npm run dist:mac` |
| What runs | Vite dev server with hot reload for the interface; main process rebuilt on change (restart `npm run dev` after changing `src/main`) | Vitest, no Electron needed: the engine, stores, validators and menus are plain TypeScript | Bundled, minified app in `out/`; installer in `dist/` |
| DevTools | Open on the interface | — | Off |
| Data folder | The OS user-data folder for ORBIS (`~/Library/Application Support/ORBIS` on macOS) | A fresh temporary folder per test | Same as development |
| Where it runs automatically | — | GitHub Actions on every push and pull request (`.github/workflows/ci.yml`): typecheck, tests, production build on Linux, macOS and Windows | — |

To try a build without touching your real profile, pass a separate data folder:
`npx electron out/main/index.js --user-data-dir=/tmp/orbis-test`.

## Git

- `master` is the development line; `main` mirrors it. Every finished feature is pushed to both.
- One commit per finished, tested feature, with a message saying what changed for the user.
- Before committing: `npm run typecheck && npm test`. CI runs the same.
- Never commit `_to_delete/`, `out/`, `dist/` or `node_modules/` (all in `.gitignore`).
- Documentation lives at the root: `PRODUCT.md` (who and what), `ROADMAP.md` (status of every
  checklist item), `ARCHITECTURE.md`, `ENGINE.md`, `DATABASE.md`, `DESIGN.md`, `SECURITY.md`,
  `IMPLEMENTATION_STATUS.md` (what was verified, and how).

## What to look at first

The window is the browser; the right-hand panel is the engine's own state. That pairing is the
whole demonstration — you watch the data structure change as you click.

1. Type `wikipedia.org` and press Enter. An entry appears in **History — this tab**, highlighted as
   current, and the badge at the top of the panel reads `12/12`: every invariant passed.
2. Visit two more sites. Three entries, marker on the last, Forward disabled.
3. Press **Back** twice. The marker moves up; the two entries below it stay visible but dim, labelled
   *forward*. Nothing was deleted — Back only moves the pointer.
4. Visit a new site. **The two dimmed entries vanish.** Forward is now disabled. That is the
   mandatory requirement. The engine's log record for it (`discarded 2`) is kept in memory and
   checked like every other; the raw log is no longer drawn on screen, where it was clutter.
5. Open a second tab and browse. Switch back. The entire right-hand panel swaps to that tab's own
   history — switching tabs writes exactly one field, `activeTabId`, and touches no history at all.
6. Try to break it: Back on a fresh tab, an empty address bar, `hello world`, closing the last tab.
   Each is refused, logged with a reason code, and still reports `PASS`. Nothing throws.

## How the history model works

Each tab holds an ordered array of entries plus an integer marker:

```
entries:      [ A, B, C, D ]
currentIndex:         ^ 2
```

Back and Forward move the marker. Visiting appends. The requirement — *a new visit after going Back
discards the forward history* — is one unconditional slice:

```ts
tab.entries = tab.entries.slice(0, tab.currentIndex + 1);
tab.entries.push(newEntry);
tab.currentIndex = tab.entries.length - 1;
```

The slice runs on **every** visit, not only when the marker is behind the end. When the marker is
already last it is a no-op, so there is no branch to get wrong.

Why an array and a marker rather than the two-stack solution this problem is usually set up to
teach: the UI must render the whole history in order, with the current position marked, after every
action. With two stacks that render is a reassembly job on every frame and the likeliest place to
introduce a bug. With an array, the render *is* the data. The two models are provably equivalent —
the back stack is `entries[0..i-1]` and the forward stack is `entries[i+1..]` reversed.

## Navigation policy, by source

A browser's history effect depends on where a navigation came from, not just on its URL. Each case
is a deliberate decision:

| Source | History effect |
| --- | --- |
| Address bar | Append, truncating any forward branch |
| Link click | Append, truncating any forward branch |
| `history.pushState` / hash change | Append, same as a link — matches pushState semantics |
| Server or client redirect | **Replace** the current entry in place; no append, no truncation |
| Reload | **No history change at all** |
| Back / Forward | Move the marker only; never append, never remove |
| Failed navigation | **No history change**; recorded in the action log instead |
| Stopped, or replaced by another navigation before it arrived | **Undone**: a new page is removed (it was never shown, and is not kept in History) and any forward branch it cut comes back; a Back or Forward returns the marker to the page still on screen |
| `target=_blank` / `window.open` | New tab, with the opener recorded as its parent |

A repeated URL is always a distinct entry. Deduplicating would make the structure unable to
represent the path the user walked: after A, B, A a deduplicated history would refuse Back even
though the user plainly has somewhere to go back to.

## The feedback loop, and why it matters

This is the subtlest hazard in the project. When you press Back, the engine moves its marker and
then drives Chromium to the target page. Chromium performs the navigation and emits `did-navigate`.
If that event were handled as a *fresh user navigation*, the engine would append an entry and
truncate the forward branch — silently destroying the exact behaviour the project exists to
demonstrate.

`src/main/engine/intents.ts` is the fix. Every navigation the engine itself causes is registered
before it is issued; when a Chromium event arrives, the handler asks the registry whether the
navigation was ours. If it was, the expectation is consumed and no history change follows. If it
was not, the navigation came from the page and is recorded.

An expectation claims only its own URL. A redirect moves it to the new URL rather than adding
another, and a load cancelled before it arrives (Stop, or a newer navigation) takes its expectation
away and undoes its history step. Expectations match at most once and expire after 10 seconds as a
last resort. Nothing is left behind to swallow the page's own next navigation: a link click, a
`#hash` change or a pushState. (Until 2026-12-04 a leftover expectation after a redirect or a Stop
could do exactly that; the live walkthrough in `IMPLEMENTATION_STATUS.md` found it.)

## Action log and consistency validation

Every action produces exactly one log record — successes, refusals and rollbacks alike — carrying a
monotonic sequence number, a before/after summary, the outcome, a reason code when refused, and the
validation verdict. A gap in the sequence numbers would prove a dropped action; there are none.

Twelve invariants are re-checked after every action. Nine are checked against a single state; three
compare the state before and after the action:

| | Invariant |
| --- | --- |
| I1 | Every tab's id is non-empty and equals its key in the tabs map |
| I2 | The active tab exists, and exists whenever any tab does |
| I3 | `tabOrder` and `tabs` hold the same id set, no duplicates |
| I4 | The marker is in bounds, or `-1` on an empty tab |
| I5 | The displayed title matches the current entry — pointer/display divergence |
| I6 | Every entry is well formed and filed under its own tab |
| I7 | After a visit, the marker is at the last index (failed truncation shows here) |
| I8 | Back, Forward and tab switching never change any path's length |
| I9 | An action leaves every tab other than the one acted on untouched |
| I10 | At least one tab exists; no relationship references a closed tab |
| I11 | At least one workspace; every tab is in one that exists; the active tab is in the active workspace |
| I12 | Every tab group belongs to an existing workspace, has at least one tab, and its tabs sit together in one run |

The validator is a pure function of state, so it is tested against hand-built corrupt states the UI
cannot produce. It reports; it never repairs — a self-healing validator hides the bugs it exists to
reveal. If an invariant fails, the dispatcher restores the previous state, marks the record
`ROLLED_BACK`, and the badge turns red naming the failed ids. The screen never shows a state the
validator rejected.

## Project layout

```
src/
  shared/          types and the IPC contract — no Electron, no React
  main/
    engine/        the navigation engine: pure logic, no Electron import anywhere
    browser/       Chromium WebContentsView lifecycle and event wiring
    index.ts       app lifecycle, window, IPC handlers
  preload/         the restricted bridge — nine functions, nothing else
  renderer/        React UI; only App.tsx holds state
tests/
  unit/            engine, validator, intents, URL handling
  integration/     the full demo sequence, asserted step by step
```

The one structural rule: **`src/main/engine/` imports nothing from Electron or React.** That is what
makes the engine unit-testable with no display, and it means the whole assignment can be verified by
`npm test` alone.

## Known limitations

Stated plainly rather than left for you to discover:

- **Back and Forward re-load the target URL** rather than using Chromium's own back-forward cache.
  This keeps our engine unambiguously the source of truth and avoids index divergence between our
  history and Chromium's, at the cost of instant restore and scroll position.
- **Partial persistence.** Open tabs (with their full Back/Forward paths), visit history,
  bookmarks and site permissions survive a restart. Workspaces, snapshots and downloads are not
  built yet.
- **Page titles** come from Chromium's `page-title-updated`; until it fires, the host name is shown.
- **Signature features:** Command Center and Tab Relationship Map are done; Visual History Map,
  Session Time Machine and Browsing Insights are partly done; Workspaces, Tab Groups, Split View,
  Focus Mode and the AI Research Assistant are not built. `ROADMAP.md` has the detail.
- **No protected video.** Netflix, Disney+ and other DRM sites will not play: stock Electron has no
  Widevine. See `ENGINE.md`.
- **No Safe Browsing, extensions, password manager or sync.** See `ENGINE.md`.

See `IMPLEMENTATION_STATUS.md` for exactly what is done, and `ARCHITECTURE.md` for the design.

## Licence

ORBIS is open source under the [MIT licence](LICENSE). Built on Electron (MIT) and Chromium
(BSD-3-Clause and others), whose licence notices ship inside every build; see `ENGINE.md`.

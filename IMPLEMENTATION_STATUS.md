# ORBIS — implementation status

Last updated: 2026-12-04 (Phase 3: professional interface)

## Verified

**Engine — 90 automated tests passing, strict type-check clean.**

| Requirement | Status | Evidence |
| --- | --- | --- |
| M1 Visit a webpage | ✅ engine + Chromium wired | `navigation.test.ts`, `view-manager.ts` |
| M2 Navigate Back | ✅ | `navigation.test.ts` |
| M3 Navigate Forward | ✅ | `navigation.test.ts` |
| M4 Open a new tab | ✅ | `tabs.test.ts` |
| M5 Switch tabs | ✅ | `tabs.test.ts` |
| M6 Independent per-tab history | ✅ | `tabs.test.ts` — isolation suite, invariant I9 |
| M7 Forward-history replacement | ✅ | `navigation.test.ts` — dedicated suite, invariant I7 |
| M8 Record every action | ✅ | `dispatcher.test.ts` — contiguous sequence numbers |
| M9 Validate after every action | ✅ | 10 invariants, `validator.test.ts`, 300-action property test |
| M10 Handle invalid input and edge cases | ✅ engine-side | `url.test.ts`, refusal suites |
| M11 Simple usable UI | ⚠️ written, not visually verified | see below |
| M12 Demonstrable and explainable | ⚠️ pending a run on the target machine | `README.md`, `ARCHITECTURE.md` |

Also done: redirect/reload/same-document/failed-navigation policies with tests; the navigation
intent registry that prevents the feedback loop; secure Electron configuration; IPC payload
validation; `window.open` becoming a managed tab with its opener recorded.

## Real-machine verification — 2026-12-03, macOS

The app has now been launched and driven on macOS. Checked in the live app (screenshots of the
engine inspector, validator 10/10 and every logged action PASS throughout):

- [x] `npm run dev` launches and the window appears
- [x] Real websites render in the page area (Google, YouTube, example.com, iana.org)
- [x] A → B → C → Back → Back → new visit: forward branch kept through Back and Reload, then
      "discarded 2 ahead" on the new visit
- [x] A link click records an entry with `navigationType: 'link'`
- [x] A redirect during a link click appends one entry for the final URL (after the fix below)
- [x] Reload leaves the forward branch intact and the loading state clears (after the fix below)
- [x] New tab starts with its own empty history; switching tabs shows the right page and path
- [x] Closing a tab that had loaded a page releases its renderer (process count 5 → 4)
- [x] Start page shows real recent and most-visited data

Bugs found and fixed:
- **Link click + server redirect erased the previous page.** `did-redirect-navigation` fires before
  commit; for a page-initiated navigation it replaced the page being left. Redirects now replace
  only when an engine-initiated navigation is in flight (`view-manager.ts`).
- **Spinner and Stop button stuck forever** after a reload or pushState that kept the title.
  `isLoading` was only cleared by a title update. New `LOAD_STOPPED` action on `did-stop-loading`.
- **Failed loads showed a blank black page.** Tabs now carry `loadError`; the native view is hidden
  and an error panel offers Try again, plus an explicit "Try http:// (not secure)" for a failed
  https:// URL. Bare hostnames still default to https:// with no silent downgrade — HTTP-only sites
  such as info.cern.ch need that button. The failed entry stays in history.
- **No window drag region** with `hiddenInset`. Tab strip and sidebar header are now drag regions.
- **Traffic lights overlapped the ORBIS wordmark** (padding 70px → 86px).
- **No single-instance lock** — a second launch shared the profile ("Database IO error").
- **`target=_blank` opened an empty tab.** The new tab's load was claimed as engine-caused, but no
  entry had been recorded. The visit is now recorded before the load (`setWindowOpenHandler`).
- **Padlock shown on a failed https:// load**, and **dark page background** made unstyled sites
  unreadable (now white, as in every browser).
- **"Try http://" offered for DNS failures**, where it cannot help (-105, -106, -137).
- **Collapsed sidebar:** traffic lights covered the first tab, and the live nav icons were squashed.

Also verified live in the second round:

- [x] Error panel: cert error (-201) and DNS failure (-105) show it; "Try http://" loads
      info.cern.ch; Try again dispatches RELOADED; no http button for the DNS failure
- [x] A second launch exits (code 0, under a second); the first window keeps the profile
- [x] `target=_blank` opens a managed, active tab with the opener recorded; the Tab Relationship
      Map shows the edge
- [x] The page area's bounds track a layout change (sidebar collapse/expand)
- [x] Collapsed sidebar: tab strip clears the traffic lights, nav icons evenly spaced

Still needs a human hand:

- [ ] Dragging the window by the tab strip — background clicks can't prove it
- [ ] Resizing the window by hand (layout tracking itself is verified above)
- [ ] Walk the full edge-case list in `README.md`

## Persistence — session restore (Phase 5, first part)

Open tabs, each tab's full path and marker (so the forward branch survives), tab order, the active
tab, opener relationships and the id counters are saved to `session.json` in the app's userData
folder and restored on launch. `src/main/persistence/session.ts`, 14 tests in `session.test.ts`.

- Saved 500 ms after the last change, and flushed on window close and on quit. Written to a temp
  file and renamed, so a crash mid-write keeps the previous session.
- On load the file is shape-checked, the counters must be ahead of every restored id, and the
  validator must pass. Anything else is moved aside as `session.json.corrupt-<time>` and ORBIS
  starts fresh.
- Not saved: the action log, and `isLoading` / `loadError`.
- Restored tabs load lazily: only the active tab loads on launch; the others load when first
  switched to.
- Sidebar-collapsed and inspector-open are kept in the renderer's localStorage.

Verified live (quit through the app menu, relaunch): tabs, titles and markers restored; Forward and
Back on a restored tab work; the background tab loads only on switch; the next new tab is `tab-3`
(no id collision); validator passes; sidebar setting survives a restart.

## Persistence — visit history

Every recorded visit is archived in `history.json` (userData): pages from closed tabs, pages dropped
from a forward branch by a later visit, and earlier sessions. `src/main/persistence/history.ts`,
9 tests in `history.test.ts`.

- An archive, not a second history model: entries are copied from engine state by id and updated
  when the engine changes them (a title arrives, a redirect rewrites the URL). Nothing feeds back
  into navigation.
- Newest 10,000 visits kept. Saved 1 s after a change and on close and quit; atomic write. An
  unreadable file is set aside; a single malformed visit is dropped, not the whole file.
- A fresh engine (first run, or a quarantined session file) starts its id counters above the
  archive's, so a new `entry-1` can't overwrite an archived one.
- History, Start (recent and most visited) and Insights read the archive merged with live tabs,
  through a new `getHistory` IPC call. Archived visits whose tab is gone are labelled "Closed tab".

Verified live: a page visited in a new tab, then the tab closed, stays on the History page and is
still there after quitting and relaunching.

Clearing history: History page → "Clear history…", then confirm. The archive is emptied and a
`clearedBefore` cutoff is written to disk at once; visits from before it are never archived or
shown again. Open tabs keep their Back and Forward, as in other browsers, so their paths still sit
in `session.json` until those tabs are closed. Chromium's own cache and cookies are not cleared.
Verified live: 5 visits → 0, file emptied, tab paths intact, the next visit recorded normally.

Not yet: clearing cache and cookies, downloads.

## Bookmarks — 2026-12-03

Star in the address bar (and Cmd/Ctrl+D) saves or removes the page on screen; one bookmark per
address. The Bookmarks page in the sidebar lists them newest first, with search, rename and a
two-step delete. Stored in `userData/bookmarks.json`, written atomically on every change; a damaged
file is set aside. Only http(s) addresses are accepted, checked in the main process.

Verified in the running app (Linux, virtual display, driven over the DevTools port): star disabled
on the Start page, enabled on a web page, saves and fills; the page lists it; rename persists to
disk. Back from a tab's first page returned to the Start page in the same run. 13 new unit tests,
185 in total.

The full checklist, item by item, is in `ROADMAP.md`.

## Command Center — 2026-12-03

Cmd/Ctrl+K, the Command button in the toolbar, or Quick Access on the Start page opens one search
box over open tabs, bookmarks, history (one result per address), ORBIS pages and actions (new tab,
back, forward, reload, bookmark, close tab, sidebar, inspector). Actions that make no sense right
now are not offered. What was typed can be opened as an address or a web search; that result leads
unless something matches the start of its title. ↑/↓, Enter, Esc. Ranking is a pure function
(`src/renderer/lib/commands.ts`) with its own tests.

Shortcuts now work while a web page has focus: the main process takes Cmd/Ctrl + T W R L D K [ ]
from the page (`before-input-event`) and hands them to the interface, which replays them. Every
other key, including copy and paste, still goes to the page.

Also fixed: a typed `localhost:…` or IP address opened as https, which local servers rarely serve;
it now opens as http.

Verified in the running app on Linux with real key presses (xdotool on a virtual display): Ctrl+K
inside a web page opened the Command Center with its search focused; a typed address opened;
searching history, ↓ and Enter opened the page; Ctrl+D inside the page bookmarked it; Ctrl+L inside
the page focused the address bar. 207 tests.

## Packaged macOS build — 2026-12-03

`npm run dist:mac` builds with electron-vite, then electron-builder 26 writes
`dist/ORBIS-0.1.0-arm64.dmg` (Apple Silicon only; `--x64` or `--universal` for an Intel demo
machine). Only `out/**` goes into the asar. Not signed with a Developer ID and not notarized: the
bundle is ad-hoc signed (`mac.identity: "-"`), because an arm64 app with no signature at all is
refused as "damaged". `codesign --verify --deep --strict` passes. There is no app icon yet; the
default Electron icon is used.

Verified on the packaged app (same user account):

- [x] The chrome loads from inside `app.asar`, preload API present, Start page renders
- [x] Session restored from the existing profile; validator 10/10
- [x] A real page loads (wikipedia.org, redirect to www recorded as `redirect`)
- [x] A second launch exits (0.15 s)
- [x] Quit, relaunch: the new tab is restored and its page loads

Bug found and fixed: **ORBIS crashed on every quit** (SIGTRAP, dev and packaged builds alike).
On the window's `closed` event, `destroyAll()` called `contentView.removeChildView()` on a window
Electron had already destroyed, which throws "Object has been destroyed"; Electron's error alert
then crashed during shutdown. Saving had already happened in `close`, so no data was lost. Teardown
now skips a destroyed window or webContents, and the module drops its references before closing the
tab views. Confirmed by a standalone repro on Electron 45 and by a clean exit (code 0, no crash
report) from the rebuilt app.

Still needs a human hand:

- [ ] Clean user account: copy the dmg, drag ORBIS to Applications, open it. Gatekeeper will block
      the first launch (right-click → Open, or System Settings → Privacy & Security → Open Anyway).
      Then browse, quit, relaunch, confirm tabs restore.

## Start page and sidebar redesign — 2026-12-03

Rebuilt to match the ORBIS mockup: violet hero with drawn mountains (CSS/SVG, no image assets),
logo ring, pill search, site shortcuts (five defaults plus up to five user-added, kept in
localStorage), and three cards: Quick Access (working actions only), Browsing Activity (real
7-day counts and sparkline from the visit archive) and Recent Sites. The mockup's "Time Spent" is
replaced by pages visited, since ORBIS does not measure dwell time; Command Center and Bookmarks
stay in the sidebar's "Coming soon" group rather than appearing as dead buttons. Site icons are
drawn locally, never fetched, so no third party learns which sites are visited.

Bug fixed along the way: the global `button { background: none; padding: 0 }` reset sat outside
Tailwind's layers and overrode every `bg-*` and `p-*` utility on buttons app-wide. Moved into
`@layer base`.

## UI redesign — implemented

A design system (`DESIGN.md`) plus a redesigned shell and six internal pages. The engine was not
touched: all eight files in `src/main/engine/` are byte-identical to the verified build, confirmed
by checksum.

| Area | Status |
| --- | --- |
| Design tokens: surface ramp, accent, type scale, radii, motion | ✅ `src/renderer/styles/app.css` |
| UI primitives: Button, IconButton, Panel, EmptyState, Badge, PlannedNotice, Stat, Meter | ✅ `components/ui/` |
| Collapsible sidebar with live and planned destinations | ✅ |
| Toolbar: four address-bar states, security indicator, Cmd/Ctrl+L | ✅ |
| Tab strip: flat-topped tabs, accent hairline, loading spinner, overflow scroll | ✅ |
| Engine inspector as a collapsible right rail | ✅ |
| Start page — real recent and most-visited data | ✅ |
| History page — real entries, day grouping, search | ✅ |
| Visual History Map — real navigation edges, SVG | ✅ |
| Tab Relationship Map — real opener relationships, distinct from the above | ✅ |
| Browsing Insights — real counts, no time-on-site | ✅ |
| Settings — two working toggles, engine and security facts | ✅ |
| Keyboard shortcuts: Cmd/Ctrl+T, W, R, L, [, ] | ✅ written, not yet verified in the app |
| Derivation layer unit-tested | ✅ 15 tests, 105 total passing |

One main-process change was required and is documented: `setViewSuppressed`. The webpage is a native
`WebContentsView` composited over the window, so it cannot be covered by DOM — opening an internal
page has to hide it explicitly. The channel validates its payload like every other.

## Not implemented

Nine of the ten signature features. Workspaces, Smart Tab Groups, Universal Command Center, Session
Time Machine, AI Research Assistant, Tab Relationship Map (the *data* is recorded — `relationships`
and `openerTabId` — but there is no view), Split View, Browsing Insights, Focus Mode.

Also absent at Phase 1: persistence, bookmarks, downloads, searchable history, keyboard shortcuts,
settings. (Session persistence has since been added — see "Persistence" above.)

This is the foundation layer, and it is the layer the hackathon grades.

## Next

1. Run it on the target machine and walk the checklist above.
2. Keyboard shortcuts: Cmd/Ctrl+T, Cmd/Ctrl+W, Cmd/Ctrl+L, Alt+Arrow. Cheap, and makes the demo
   feel like software.
3. Click a history entry to jump to it. Three lines, since the marker is an index — and a strong
   answer to "what if I want to go back three pages?"
4. Only then consider a hero feature. Visual History Map is the one worth having, because it is a
   view over the data structure the assignment is about.

## Privacy and recovery — 2026-12-04

**Website storage separated.** Web pages now use their own session (`persist:web`) for cookies,
storage and cache, apart from the ORBIS interface. One-time effect: sites signed in before this
change need signing in again.

**Clear browsing data** (Settings): history, cookies and site data, cache, site permissions and
bookmarks, in any combination, with a two-step confirm. Verified live: a cookie and localStorage
value set by a page were gone afterwards; ORBIS's own sidebar setting was kept.

**Permission prompts.** A site asking for camera, microphone, location or notifications gets a bar
under the toolbar naming the site by origin ("http://localhost:8765 wants to show notifications"),
with Block and Allow. The answer is remembered per origin in `userData/permissions.json` and listed
in Settings → Site permissions with Reset. Harmless features (fullscreen, writing to the clipboard,
pointer lock, protected video) are allowed; everything else (USB, serial, MIDI, reading the
clipboard, screen capture) is refused. A question is dropped, unanswered, when its tab navigates or
closes. The ORBIS interface's own session refuses every request. Verified live: prompt shown,
Allow granted, second request answered without asking, Block denied after clearing permissions.

**Crashed pages.** When a page's process dies, the tab shows "This page crashed" and a Reload
button; other tabs are unaffected; a background tab that crashed reloads when opened. Verified by
crashing a page through the DevTools protocol and reloading it.

Also fixed: the Settings switches drew their knob outside the track; Settings no longer says
nothing is saved between launches.

226 tests.

## Tabs and context menus — 2026-12-04

**Back to the opening tab.** On the first page of a tab a link opened (`target=_blank`, "Open
Link in New Tab"), Back closes the tab and returns to the one that opened it, as Safari does. If
that tab has since been closed, Back goes to the Start page instead. Verified live: a
`target=_blank` link opened a tab; Back closed it and showed the opener's page.

**Duplicate a tab** (tab right-click menu, or Command Center → Duplicate tab). The copy has the
same pages and the same place in them, opens next to the original and is shown. Its Back and
Forward are its own (invariant I9 holds: entries get new ids). Copied entries carry `copyOf`, so
History and Insights do not count them as new visits; a page opened in the copy afterwards is a
real visit. Verified live: duplicated a tab at the first of two pages, Forward in the copy loaded
the second, the original was unchanged, History gained nothing.

**Right-click menus**, native (`src/main/browser/context-menu.ts` decides the items, tested
without Electron):

- On a page: a link gets Open Link in New Tab (in the background) and Copy Link Address; an
  image, Open Image in New Tab and Copy Image Address; selected text, Copy and Search the Web;
  a text field, Undo, Redo, Cut, Copy, Paste, Select All (enabled as the page allows). Otherwise
  Back, Forward (off when there is nothing ahead) and Reload, which take the same steps as the
  toolbar buttons. Only http(s) links and images are offered.
- On a tab: Reload, Duplicate, Copy Link (tabs with a page), Close Tab, Close Other Tabs (off on
  the last tab).

Verified live: Open Link in New Tab opened a background tab with the opener recorded; tab menu
Duplicate and Close Other Tabs.

249 tests.

## Phase 2 verified end to end — 2026-12-04

Every Phase 2 item was walked in the running app (Linux, Electron 45.6) against a local test site
with redirects, a 20-second page, a 404 and new-tab links, plus example.com and a Google search.
37 checks, all passing after the fixes below:

| Area | Checked |
| --- | --- |
| Launch, real site, address bar | example.com typed into the address bar loads, title and address shown |
| Search | Words in the address bar open a Google search |
| Back, Forward | Toolbar Back twice, Forward once; the page on screen matches the engine each time |
| Reload | Path and position unchanged; logged as RELOADED |
| Forward cut | a, b, c, Back, Back, Forward, new page d → a, b, d |
| Stop | Loading stops within a second; the stopped page is gone from the tab and from History; the address bar shows the page still on screen |
| Replaced load | A slow page replaced by a newly typed address is dropped |
| Stopped Back | Back to a slow page, then Stop: the marker returns to the page on screen |
| Stopped over a forward branch | The cut forward branch comes back |
| Redirects | 301 → 302 chain typed, and a redirect from a link click: only the final page is kept |
| Same-page | `#hash` and pushState are recorded as steps |
| Failures | DNS failure and refused connection show the error panel; a 404 shows the site's page |
| Invalid input | Empty, `http://` and 5,000-character input refused, history untouched; `javascript:`, `file:`, `chrome:` searched for, never opened |
| Tabs | New, switch by click, independent history, duplicate, close, the last tab refused |
| Many tabs | 30 more tabs opened and loaded in 3.6 s; 19 closed in a row |
| Log, validation | 207 records, contiguous; every action kind seen; validation passed after every action; Inspector 10/10 |
| Unexpected closure | ORBIS killed with `kill -9`, relaunched: both tabs, full paths and positions restored, boot validation passed |
| Crash | Page process crashed: "This page crashed" shown, Reload brings it back |

**Fixed: leftover navigation expectations swallowed the page's own navigations.** After a
redirect, or after Stop, an expectation was left waiting for up to 10 seconds and matched any URL.
In that window a link click was mistaken for a redirect of ORBIS's own load (replacing the previous
page in history), and `#hash` and pushState steps were not recorded at all. Now an expectation
claims only its own URL, a redirect moves it instead of adding one, and a cancelled load takes its
expectation away.

**Fixed: Stop left a page that never loaded in history.** The engine records a typed address when
the load starts. Stopped before the page arrived, that entry stayed: the address bar and Back were
then one page off from the screen, and the page was listed in History. Electron 45 reports a
stopped or replaced load only by rejecting `loadURL` (`ERR_FAILED` for Stop, `ERR_ABORTED` when
replaced); no `did-fail-load` arrives. That rejection now dispatches a new engine action,
`NAVIGATION_ABORTED`, which removes the page (or, for Back/Forward, returns the marker) and is
logged and validated like every other action.

A page typed over a forward branch cuts the branch when the load starts; stopped, the branch comes
back (verified live: a, b, c, Back, Back, type a slow page, Stop → a, b, c with Forward available).
A page replaced by a newer navigation does not bring it back: the newer one decides.

267 tests.

## Phase 3: professional interface — 2026-12-04

Every screen was screenshotted at 1440×900 and 900×600 and audited against the Start page and
sidebar (the mockup's look). What was wrong, and what changed:

| Found | Fixed |
| --- | --- |
| 133 one-off colours, sizes and radii across the pages (raw hex, `text-[11px]`, `white/[0.06]`) | Replaced with tokens (`DESIGN.md`); a 10-step type scale, four radii, three shadows. Only logo artwork keeps raw colours |
| History, Bookmarks, Insights, Settings, Tab Map and Visual History looked like an older app: small text, flat grey cards | Restyled with the shared `PageShell` and `Panel`: the mockup's raised cards, one step larger text, wider columns |
| On Windows and Linux the app menu bar took 27 px, pushing the bottom of the sidebar off screen | Menu bar hidden (Alt shows it), as browsers do; window background set so resizing never flashes white |
| At 900 px wide the sidebar and inspector left the page a narrow strip | Below 1180 px the sidebar becomes icons and the inspector steps aside; both can still be opened |
| Engine codes on screen ("address-bar", "same-document") | Words: "Address bar", "Within the page", "Back or Forward" |
| Three different ad-hoc delete confirmations | One `Confirm`: the question in place, red action naming what it does, Cancel focused, Esc cancels |
| No motion except the loading sliver; pages and the Command Center appeared abruptly | Four short entrance animations on one curve; all off with reduced motion |
| No way to switch tabs from the keyboard | Ctrl+Tab / Ctrl+Shift+Tab (wrapping), ⌘1–8 and ⌘9 (last), also from inside a web page; every shortcut listed in Settings |
| Native checkboxes drawn in the platform's light style | `color-scheme: dark` and the accent colour for every native control |

Verified live (Electron under Xvfb, real key presses through `xdotool`): every new shortcut from
inside a page, Confirm's focus and Esc, the compact layout at 900×600, the Command Center's
entrance. 272 automated tests pass (shortcut mapping and navigation labels added); type-check clean.

## Workspaces — 2026-12-04

Engine: every tab belongs to a workspace (`Tab.workspaceId`); state adds `workspaces`,
`workspaceOrder`, `activeWorkspaceId`. New actions `WORKSPACE_CREATED`, `WORKSPACE_SWITCHED`,
`WORKSPACE_RENAMED`, `WORKSPACE_DELETED`, `TAB_MOVED`, all in `src/main/engine/workspaces.ts`. None
touch a tab's entries or marker. New invariant **I11**: at least one workspace, every tab in an
existing workspace, every workspace non-empty with a `lastActiveTabId` of its own, the active tab
in the active workspace. Rules: a new workspace gets one empty tab; a tab opened from another
stays with its opener's workspace; a workspace's last tab can't be closed or moved out; deleting a
workspace closes its tabs (refused for the last workspace); moving the active tab away leaves you
in your workspace on its neighbour. 16 new tests (288 total).

Persistence: session snapshot version 2. A version-1 file migrates: every tab into "Personal",
remembering the active tab.

Interface: the sidebar's static "Personal Workspace" card is replaced by a real switcher (one row
per workspace with colour, name and tab count; hover for rename/recolour and delete with an
in-place confirm; + to create). Collapsed, a coloured dot per workspace. The tab strip, keyboard
tab shortcuts and "Close other tabs" act on the active workspace only. The tab menu gains "Move to
{workspace}". The Start page badge shows the active workspace.

Verified in the running app (macOS, built app on a separate profile, driven over the DevTools
port): created "Thesis" from the sidebar → active, with its own empty tab, Start page shown, badge
reads "Thesis"; quit and relaunched → both workspaces and the active one restored; switched to
Personal → its tab; renamed Thesis to "Research" and recoloured green; loaded example.com in
Personal, switched to Research (Start page) and back (web view of example.com); deleted Research
via the confirm → its tab closed, one workspace left, no delete button offered on it; collapsed
sidebar shows one dot per workspace. Every action passed all 11 invariants. Not verified live: the
native "Move to" menu item (native menus can't be driven over the DevTools port; covered by tests).

## Visual History Map — 2026-12-04

Engine: every visit now records `fromEntryId`, the visit it was reached from (the page on screen
when the navigation started; for a tab's first page, the page its opener showed). Kept in the
history archive, so a branch discarded by Back-then-visit still has its edge. Visits recorded before
this have no edge, except within open tabs, whose order is itself a record.

Model (`src/renderer/lib/visitGraph.ts`, 11 tests): one node per page (URL without #fragment),
grouped by site; edges only for recorded navigations, counted, kinded as link / typed / new tab /
other. No edge is inferred from domain, timing or similarity. Deterministic radial layout: you at the
centre, sites on an inner ring, pages fanned out beyond. Replaces the per-tab path list
(`buildHistoryGraph` removed).

Page: stats (pages, sites, navigations, days), time range (today / 7 / 30 days / all), filterable
page list by site, the canvas, a sites slider (most visited first), edge-kind toggles. Canvas: wheel
or pinch zoom at the cursor, drag to pan, + − 0 and arrow keys, zoom buttons with percentage, fit.
Click selects a page or site and centres it beside a details panel (visits, first/last, came from,
went to — each clickable); Focus hides everything not one navigation away; double-click, Enter or
Open page loads it.

Verified in the running app (macOS, built app, separate profile, driven over the DevTools port):
real link clicks on Wikipedia including Back then a different link; the map showed 7 pages on 4
sites with the discarded branch (Application software → Computer operator) still drawn; restart kept
it; fit, wheel zoom at cursor, drag pan, `0` to refit and the zoom buttons each changed the transform
as expected; selecting Application software listed Web browser as came-from and both branches as
went-to; Focus left exactly the hub, the site and its four connected pages; Open page loaded the page
and switched to it (for a slow page, the switch waits for the load); Today range and edge toggles
applied. Not driven: a real trackpad pinch (handled as ctrl+wheel).

## Start page orb — 2026-12-04

`ParticleOrb`: a slowly turning sphere of 7,000 points on a 2D canvas, in the theme's own colours
(read from the CSS tokens), with ribbons of light (the contour lines of two drifting wave fields
on the surface) and a bright rim. Sits behind the ORBIS wordmark on the Start page only; quieter
across the band where the wordmark and tagline sit. Leans slightly toward the mouse and brightens
on the side facing it, easing back when the pointer leaves. Stops while the page is hidden or
scrolled away; with Reduce Motion on, one still frame and no mouse reaction. Inspired by a
reference clip, but drawn in code rather than embedding a video: sharp at any size, on-brand
colours, no licensing question. Measured in the running app: 121 fps with the orb, 119 without.

## Back and Forward fixes — 2026-12-04

The problem: on YouTube (and GitHub) the Back button looked dead or went nowhere, and there
was no way back to the Start page.

The cause: sites change their own address while loading. YouTube and GitHub call
`history.replaceState` to settle on a canonical address, and on a first visit YouTube reloads
itself once (`?themeRefresh=1`). ORBIS recorded each of these as a new visit, leaving hidden
copies of the same page behind it, so Back "went back" to the same page. One tab had collected 28
copies of github.com.

The fix:

- **Replacements are not visits.** If Chromium's active history index did not move forward, the
  page replaced its entry. This holds for in-page changes (`replaceState`) and for full loads over
  itself (reload, `location.replace`, YouTube's refresh). A new engine action, `URL_REPLACED`,
  updates the current entry in place: same id, path length unchanged, checked by I8. An address
  equal to the current one is never a new visit.
- **Backspace is Back**, in the web page and on ORBIS pages, except while typing in a field
  (inputs, text areas, editable content, and controls such as sliders or grids).
- **A visit from the Start page that Back reached starts the tab's path over**, as in Chrome.
  For example: GitHub, Back to Start, then YouTube leaves just YouTube, so Back from YouTube
  returns to the Start page rather than to GitHub. If that load is stopped, the old path comes
  back. This is the `fromStart` flag on `NAVIGATED`.

Tests: `tests/unit/url-replaced.test.ts` has 8 tests. The suite has 304 tests, all passing, and
typecheck is clean.

Verified in the running app (fresh profile, built app):

- Opening YouTube from the Start page records 1 entry. YouTube's self-refresh and address
  tidy-up show as two `URL_REPLACED` records.
- GitHub stays at 1 entry after 30 s.
- A real Backspace key press in the YouTube page went Back to GitHub. Another on GitHub, the
  tab's first page, went to the Start page.
- A YouTube search is 1 step. Back went results → YouTube home → GitHub → Start page, and
  Forward ×3 returned to the results.
- GitHub → Back to Start → YouTube left the path as just YouTube. Back went to the Start page
  and Forward returned to YouTube.
- An example.com link click (a full load with a redirect) still adds a step. Back ×3 reached
  Start and Forward ×3 reached the end.
- No invariant failures throughout.

Not verified with a real key press: Backspace inside a text field. The test tool sent it through
accessibility instead of as a keystroke. The guard is in code (`BACKSPACE_IS_BACK` in
`view-manager.ts`, `isEditable` in `App.tsx`).

## Phase 4 completed: signature features — 2026-12-03

All ten signature features now work in the app. Built in this round:

- **Smart Tab Groups** (`engine/groups.ts`). Create a group from a tab's menu or ⌘K. Rename by
  double-clicking its label, recolour, fold and unfold, add a new tab to it, ungroup it or close it.
  Move tabs between groups. "Group Tabs by Site" groups tabs from the same site. A link opened from
  a grouped tab joins the group. New invariant **I12**: each group has at least one tab, its tabs
  sit together in one run, and it stays in one workspace. Saved in `session.json` (version 3).
- **Split View** (`SplitPanes.tsx`, `ViewManager.setSplit`). Shows two native page views side by
  side. Clicking a pane makes its tab active, so Back, Forward and the address bar act on that pane.
  The divider can be dragged or moved with the arrow keys. Panes can be swapped or closed.
- **Focus Mode** (`focusMode.ts`, `FocusBar.tsx`, `shared/focus.ts`). Start it with ⌘⇧F. It hides
  the tab strip, sidebar and inspector, and can run on a timer. It can also keep chosen sites
  closed: the main process refuses them in the address bar, in links and in new windows. A tab
  already on a blocked site is covered, not closed.
- **Session Time Machine** (`persistence/snapshots.ts`, `engine/restore.ts`,
  `TimeMachinePage.tsx`).
  - Snapshots are taken every 10 minutes when tabs have changed, on quit, and on demand.
  - Restore can put a snapshot beside the current session, or replace it after confirmation. A
    replace saves the current session as a snapshot first.
  - Restored workspaces, tabs, groups and entries all get fresh ids. Their entries are marked
    `copyOf`, so they don't count as new visits.
  - A restore is one engine action, `SESSION_RESTORED`, validated like any other.
- **Browsing Insights**:
  - date ranges (today, 7 days, 30 days, all) and a site filter;
  - visits by day and by hour, busiest hour, and "sittings" (runs of visits with no gap over
    30 minutes).
  - Still no time-on-site figure.
- **Research Assistant** (`main/assistant.ts`, `shared/assistant.ts`, `ResearchPanel.tsx`).
  - Uses Claude `claude-opus-5-5` through the official `@anthropic-ai/sdk` with the user's own key.
  - The key never reaches the window. It is encrypted with Electron `safeStorage`, or kept in
    memory where there is no keychain.
  - Page text is read with `innerText` in an isolated world: 40,000 characters per page,
    120,000 in total.
  - Answers stream into the panel and cite numbered sources; each source switches to its tab.
  - Each answer shows its token use.
  - Bad-key, rate-limit, overload, network and refusal errors are explained in plain words.
  - Requests use server-side fallbacks (`fallbacks: 'default'`, beta
    `server-side-fallback-2026-07-01`).

The engine inspector's action log has been removed from the screen. It was clutter. The engine
still logs and validates every action, and the inspector keeps the tab's path and the invariant
badge.

Tests: 348 unit tests, all passing (groups, restore, snapshots, focus, insights helpers,
assistant helpers). Typecheck is clean.

Verified in the running app (Xvfb, built app, local test pages):

- **Groups.** Create, fold, rename, remove and group by site all work, and the engine stays valid.
- **Split View.** Both pages appear in the real composite. Clicking a pane focuses it. Each pane
  keeps its own history, and Back works in the focused pane. Resize, swap and close-pane work.
- **Time Machine.**
  - Save and restore beside work: open tabs are kept, restored paths are intact, and the restored
    active page loads.
  - Replace saves a "Before restore" snapshot first and leaves exactly the snapshot's tabs.
- **Insights.** The charts render, and the Today and 7-day ranges switch.
- **Focus Mode.**
  - The bar shows and the tab strip and sidebar are hidden.
  - A blocked site is refused with `BLOCKED_BY_FOCUS` while other sites open normally.
  - Ending the session brings everything back and lifts the block.
- **Assistant.**
  - It asks for a key first and rejects a malformed one.
  - With a well-formed test key, the request went to Anthropic. The rejection was shown as "did
    not accept the API key", and the page was listed as source [1].
  - Not verified: a real answer, which needs a real key.

## Phase 7: Security and privacy — 2026-12-04

Hardening (code):

- **The interface view is sandboxed.** It was `sandbox: false`, and now every view is sandboxed.
  The bridge still works; `require` and `process` are undefined in the interface.
- **IPC answers only the ORBIS interface.** All handlers go through `handle()`, which checks the
  sender is the chrome view showing ORBIS's own document (`src/main/ipc-guard.ts`, unit-tested).
- **External links open only if http(s).** Before, any scheme was passed to the OS.
- **The interface session refuses permission checks** as well as requests.
- **The Backspace-is-Back check runs in an isolated world**, so a page cannot fake its answer.
- **Stored files are owner-only** (`private-file.ts`). Clearing history or bookmarks also deletes
  the damaged copies ORBIS set aside.
- **Electron fuses on the packaged app:** no run-as-Node, no `NODE_OPTIONS`, no `--inspect`,
  cookie encryption, and bundle integrity checking with code loaded only from that bundle. Turning
  off `grantFileProtocolExtraPrivileges` broke loading the interface, so it was left on.
- **CI** fails on any high or critical vulnerability in shipped dependencies and runs gitleaks
  over the full history. Dependabot is configured. Secret file types are gitignored.

Policies: `PRIVACY.md` and `TERMS.md` are drafts awaiting the owner's approval, readable in full in
Settings → Privacy. `SECURITY.md` gained sections on private reporting, the urgent update process,
stored data, secrets, the AI key design and dependencies.

Also corrected:

- Settings still listed Workspaces as planned; it now lists Smart tab groups.
- Settings said 10 invariants; it is 11.
- The inspector badge showed a hardcoded "10/10" until the first command.

Merged with the Phase 4 commit (`dddb6d9`), which arrived on GitHub during this work and added
the Research Assistant, tab groups, Time Machine, Focus Mode and Split View:

- Its 18 new IPC handlers now go through the same sender check.
- `PRIVACY.md`, `TERMS.md`, `SECURITY.md` and Settings describe the assistant as it works: off
  until a key is entered, nothing sent until you ask, and the key in the keychain.

Tests: 355 passing, including 7 new ones in `tests/unit/security.test.ts`. Typecheck is clean.
`npm audit --omit=dev` finds 0 vulnerabilities.

Verified in the running app:

- Built app: the bridge is present in the interface, Node globals are absent, and a navigation
  works.
- On github.com there is no bridge, `require` or `process`.
- The data folder is `drwx------` and the JSON files are `-rw-------`.
- Settings → Privacy shows the policy with all 11 sections and its table.
- Packaged app (`dist:mac` with the fuses): it loads from `app.asar` and navigates. A macOS pop-up
  appeared on first launch, probably the keychain asking about the cookie-encryption key.

Not done:

- The `tar` and `minimatch` build-tool advisories. Changing installed packages was not permitted
  in this session, and the fixes are major versions electron-builder does not yet support.
- An update check (it would need a server and a policy change).

## Opening the page a tab already shows is a reload — 2026-12-04

Before, if a tab showed GitHub and you went Home and opened GitHub again, a second GitHub entry was
added, so Back went to the same page. Now, as in Chrome, opening the page the tab already shows
reloads it: no new entry, and the forward branch is kept. The decision is
`isSameEntryVisit` in `src/main/engine/navigation.ts`; addresses are compared after normalising, so
`github.com` matches `https://github.com/`. It does not apply when the Start page was reached by
Back; there the path starts over. The navigate handler dispatches `RELOADED` for this case.

Tests: 3 new in `tests/unit/url-replaced.test.ts`, 358 in total, all passing. Typecheck is clean.

Verified in the running app (fresh profile):

- GitHub → Home → GitHub: the tab has 1 entry, the log shows `RELOADED`, and the page is shown.
- Back then went to the Start page, with Forward enabled.

## Phase 8: Installable application — 2026-12-04

Changes:

- **Dev and production are separate.**
  - The installed app has no developer tools in the interface (`devTools: isDev`).
  - Its menu (`src/main/app-menu.ts`, tested) has no Reload or DevTools items, and no File menu.
    The File menu's Close Window would take Cmd+W, which ORBIS uses to close a tab. The Edit menu
    stays, so copy and paste keep working.
  - Development runs use their own data folder, `ORBIS Dev`. Before, `orbis` (dev) and `ORBIS`
    (installed) were the same folder on macOS, which ignores case. They shared history and the
    one-copy lock, which is why an installed copy once handed over to a dev copy and quit.
- **Smaller app.** React, React DOM and lucide-react moved to devDependencies, since they are
  already bundled into the interface. `app.asar` went from 32 MB to 19 MB, and only the Anthropic
  SDK ships in `node_modules`.
- **Installers.**
  - macOS: `dist:mac` builds Apple Silicon and Intel DMGs.
  - Windows and Linux: `dist:win` (NSIS: choose a folder, Start menu, desktop shortcut, data kept
    on uninstall) and `dist:linux` (AppImage, deb).
  - `.github/workflows/release.yml` builds all three on a `v*` tag and attaches them to a draft
    release.
- **Metadata:** copyright, homepage and repository. `INSTALL.md` covers download, first open
  (Gatekeeper and SmartScreen), the keychain question, data folders, upgrading, uninstalling and
  troubleshooting. README links to it.
- **Upgrade bug fixed.** A version-1 saved-tabs file, from before Workspaces, was labelled version
  3 by its migration. That skipped the step that adds tab groups, so the file was rejected and set
  aside, and the user's open tabs were lost. The migration now produces version 2 and every later
  step runs. The existing test missed it because it built its "old" file from a current one
  without removing the groups; corrected. `tests/unit/upgrade.test.ts` uses the real file saved by
  the old release. The new tests fail on the old code and pass on the fix.

Tests: 366 passing. Typecheck is clean.

Verified on the packaged app (Apple Silicon DMG):

- Mounted the DMG (layout: ORBIS plus an Applications link), copied the app out, and confirmed its
  signature is intact.
- Launched with no Node.js on the PATH and an empty profile: the interface loads from `app.asar`,
  the tab starts empty, and there are no failures.
- Browsed and bookmarked; the files were written `-rw-------`. Quit cleanly (SIGTERM). On relaunch
  the tab, history and bookmark came back.
- `Info.plist` has the identifier, version, copyright, category, and camera, microphone and
  location descriptions.
- Upgrade: built the real pre-Workspaces release (`db59f1d`), used it (2 tabs, a Back step, a
  bookmark), then launched the current build on the same data. Before the fix: tabs lost, file
  quarantined. After: both tabs with their Back history, the bookmark and 3 history visits, with
  no failures and nothing quarantined.
- Uninstall: deleting the app leaves no process and keeps the 4 data files.
- Gatekeeper: `spctl` rejects the app, as expected for an ad-hoc signed build. `INSTALL.md`
  explains Open Anyway.

Not verified:

- The default data folder location on this Mac. Your real `~/Library/Application Support/ORBIS`
  holds your data and Electron ignores a changed HOME, so the installed app was always run with a
  test profile.
- Install on a truly clean Mac or a new user account.
- The Windows and Linux installers, which are only buildable on GitHub Actions.
- The Intel DMG beyond building it.

## macOS: signing and notarization — 2026-12-04

This Mac has no code-signing identities (`security find-identity` found 0), and an Apple Developer
Program membership can only be set up by the account holder. So everything up to the certificate
is done:

- **Hardened runtime** is on in every macOS build. Entitlements are in
  `signing/entitlements.mac.plist`. (`build/` is not writable from these sessions.)
- **`npm run dist:mac`** now runs `scripts/dist-mac.mjs`. With a Developer ID certificate (in the
  keychain, or `CSC_LINK`) it signs with it, and notarizes when the Apple credentials are set.
  Without one it ad-hoc signs, and the first output line says which. Before, removing the fixed
  `identity: "-"` made electron-builder skip signing entirely, which Apple Silicon can refuse.
- **Release workflow:** the macOS job gets `CSC_LINK`, `CSC_KEY_PASSWORD`, `APPLE_ID`,
  `APPLE_APP_SPECIFIC_PASSWORD` and `APPLE_TEAM_ID` from repository secrets, scoped so the Windows
  job never sees the Mac certificate.
- **Docs:** `INSTALL.md` → For maintainers has the one-time Apple setup, the local commands, how to
  check the result (`spctl`, `stapler`) and the secrets table.

Verified on the built DMGs:

- Installed both from their DMGs, and both signatures are valid.
- Apple Silicon: `flags=0x10002(adhoc,runtime)`, with all six entitlements present. It launched
  with no Node.js on the PATH, and the interface works.
- Intel: confirmed an `x86_64` binary. It launched through Rosetta and the interface works.
- During the Apple Silicon run a macOS pop-up appeared and GitHub's page did not render. Most
  likely the keychain question for the cookie key is holding up website storage. It was left for
  the user to answer.

Not done (needs the certificate): a real Developer ID signature, notarization, stapling, and a
first launch with no Gatekeeper warning on another Mac.

## Phase 9: Automatic updates — 2026-12-04

Built on electron-updater 6 (`src/main/updates.ts`, rules in `src/shared/updates.ts`):

- **Versioning and channels:** SemVer, `v` tags, betas as `X.Y.Z-beta.N` published as GitHub
  pre-releases. Stable or Beta in Settings → Updates. Downgrades are off. See `RELEASING.md`.
- **Distribution:** releases go to the public repository `darshith2527-sketch/orbis-releases`
  (configured as `build.publish`, so `app-update.yml` in the app points there). The Release
  workflow checks the tag matches `package.json`, takes the notes from `CHANGELOG.md`
  (`scripts/release-notes.mjs`), builds every platform with a mac `.zip` for the updater, and
  creates a draft release there with `RELEASES_TOKEN`. Without that secret it publishes nothing
  and says so.
- **Consent:** a bar on first launch asks once. No request is made until the answer is yes.
  Automatic checks run at most every 6 hours; Check now works by hand.
- **Flow:** available → Download → progress → Restart to update. Before installing, open tabs
  and history are flushed and a "Before update" Time Machine snapshot is taken.
- **Where ORBIS can't replace itself** (Mac without a Developer ID signature, Linux `.deb`), the
  button is "Get it from GitHub" and Settings says why.
- **Docs:** `PRIVACY.md` (Updates section, `updates.json`, the update caches), `TERMS.md`,
  `SECURITY.md` (Automatic updates), `INSTALL.md` (Updating), `RELEASING.md`, `CHANGELOG.md`.

Tests: `tests/unit/updates.test.ts` covers prefs validation, the consent and interval rule,
release notes as plain text (HTML and Markdown), the CHANGELOG extractor, error wording, and the
test-feed address check.

Verified in the packaged app. Built 0.1.0 (ad-hoc, arm64) and a 0.1.1 update, served 0.1.1 from
`http://127.0.0.1:8710` with `ORBIS_UPDATE_FEED`, and used a fresh profile:

- The consent bar appeared. Answering **No** saved `updates.json` (mode 0600), hid the bar, and
  the feed server received no request.
- Turning checks on in Settings checked at once. The bar said "ORBIS 0.1.1 is available. You have
  0.1.0." What's new showed the notes as plain text. Settings showed version, last check, channel
  and notes. Because the build is ad-hoc signed, the action was "Get it from GitHub", with the
  explanation.
- After a restart within 6 hours, no automatic check ran.
- With `ORBIS_UPDATE_ALLOW_UNSIGNED=1`, Download fetched the zip, passed the SHA-512 check, and
  Apple's updater refused it ("code failed to satisfy specified code requirement(s)"). ORBIS
  showed "The update was not signed the same way…", with Try again and Release page, and kept
  running 0.1.0.
- With a wrong `sha512` in the served manifest, the download was refused ("did not match the
  published checksum") and the pending download was removed.
- With the feed server stopped: "Could not reach GitHub…".
- Switching to Beta was saved.

Not verified: a completed in-place install. That needs a Developer ID-signed Mac build, or a
Windows or Linux machine. The release workflow hasn't run against the real `orbis-releases`
repository yet; it doesn't exist yet.

## Phase 10: Website and download page — 2026-12-04

Hosting: GitHub Pages on the public `orbis-releases` repository, at
`https://darshith2527-sketch.github.io/orbis-releases/` until a domain is bought. No framework:

- `site/index.html`: what ORBIS is, signature features, download, system requirements,
  installation, troubleshooting. `site/partials.html` holds the shared header and footer.
- `site/download.js`: reads `releases/latest` from GitHub's API in the visitor's browser and
  offers the installer for their system, with version, release date, file size and SHA-256 (when
  GitHub provides one). Mac chip from `userAgentData` where the browser reports it, otherwise the
  visitor chooses, with how to check. No release yet, or GitHub unreachable: the page says so and
  links to the releases page.
- `scripts/build-site.mjs` builds `site-dist/`. It generates install, privacy and terms pages from
  the Markdown files with `scripts/site-markdown.mjs` (escapes everything; no maintainer section),
  plus a 404 page, `.nojekyll`, and `CNAME` when `SITE_DOMAIN` is set.
- `scripts/check-site.mjs` checks links, anchors and downloads. `.github/workflows/site.yml`
  publishes to `gh-pages` on `orbis-releases` and rechecks daily.
- No cookies, analytics or third-party scripts. A Content-Security-Policy allows only the site's
  own files and `api.github.com`.
- Contact and bug links go to `orbis-releases` issues and private security reports, because the
  source repository is private. `PRIVACY.md`, `TERMS.md` and `SECURITY.md` now point there. The
  site and terms no longer call ORBIS open source, since its source isn't public.
- Requirements are taken from the built app: `LSMinimumSystemVersion` 13.0 (macOS Ventura), about
  280 MB installed.

Screenshots (`site/assets/`) were taken from the packaged app, with a fresh profile and real pages
(Wikipedia, GitHub, MDN). macOS refused OS screen capture here, and web pages render in separate
views. So for the browsing shot, Chromium captured the page view and it was laid exactly over the
page area of the interface before capturing that. The Map, Command Center and Start page shots are
interface-only, as they appear. A first attempt that mixed two tabs was discarded.

Tests: `tests/unit/site.test.ts` (installer matching, drafts and empty releases, size and date
formats, OS and chip detection, recommendations, Markdown escaping and conversion).

Verified in the built-in browser:

- No release (the real state today): "No release has been published yet" with the releases link.
- With the sample release: version, date, sizes and hashes. Recommended download only when the
  chip is known.
- At 375 px: no horizontal scroll; the installer rows stack.
- Install page: the maintainer section is left out, and `#troubleshooting` works. Privacy page:
  `#updates` works.
- `check-site.mjs`: internal links and anchors pass. The 4 GitHub addresses on `orbis-releases`
  return 404 until you create the repository. Downloads can't be checked until a release exists.

## Phase 11: public release preparation — 2026-12-04

- **Secrets.** Scanned the whole history for Anthropic, GitHub, AWS, Google and Slack keys, private
  keys and `.env` or certificate files. None were found. Every commit uses the project's public
  author address.
- **Installers tested as a user would.** `scripts/smoke-test.mjs` starts an installed ORBIS and
  checks:
  - the interface loads;
  - the engine answers;
  - a local page opens and is recorded;
  - every invariant passes.

  It then quits. Run here by hand on both Linux installers:
  - the AppImage, and the `.deb` installed with `apt`: all 7 checks passed;
  - the `.deb` also uninstalled cleanly.
- **Release workflow.** It now installs and tests each platform's own installer before drafting
  the release, and adds `SHA256SUMS.txt`.
  - Its first full run found two release blockers, both fixed:
    - an empty `CSC_LINK` broke the unsigned macOS build;
    - Windows read the release-notes option as a file name.
  - It also found the Windows test failure that had made CI red since Phase 7: the file-permission
    tests checked Unix modes, which Windows doesn't have.
  - Final run: macOS, Windows and Linux all built, installed and passed. CI is green on all three.
- **Integrity.** The SHA-512 values in the update manifest match the Linux files, and
  `sha256sum --check` passes.
- **Feedback without telemetry.** Help → Report a Problem and Suggest a Feature open a
  pre-filled GitHub issue in the user's browser.
  - Unexpected process exits are noted in `problems.json`, on the user's computer and without
    addresses.
  - The ORBIS window reloads itself if its renderer dies.
  - Issue forms are added. 400 tests pass.
- **Not done here (account actions):**
  - creating `orbis-releases` and `RELEASES_TOKEN`;
  - making the source public;
  - pushing the `v0.1.0` tag and publishing the draft;
  - turning on Pages;
  - announcing.

**Change, same day: one public repository.** At the owner's choice, releases, the website and
issues now live in this repository, not in a separate `orbis-releases`. The release job drafts
releases here with the workflow's own token, and the site deploys with GitHub Pages (source:
GitHub Actions). No personal access token is needed. The update checker, download page, Help menu
and documents all point here. The site is at `https://darshith2527-sketch.github.io/orbis/` once
the repository is public.

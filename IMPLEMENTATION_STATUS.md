# ORBIS — implementation status

Last updated: 2026-12-03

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

## Not verified — honest gap

**The Electron application has never been launched.** It was authored and type-checked in a headless
Linux container, which cannot display a browser window. Everything in `src/main/`, `src/preload/`
and `src/renderer/` is correct as far as the compiler and the engine tests can establish, and
nothing more than that is claimed.

What needs a real run on the target machine:

- [ ] `npm install && npm run dev` launches and the window appears
- [ ] A real website renders inside the page area
- [ ] The page area's bounds track the layout on resize, and the Chromium view lands in the hole
- [ ] Switching tabs shows the right page (exactly one view visible)
- [ ] The A → B → C → Back → Back → visit D sequence behaves as the tests say
- [ ] A link click inside a page records an entry with `navigationType: 'link'`
- [ ] A redirecting URL replaces rather than appends
- [ ] Reload leaves the forward branch intact
- [ ] `target=_blank` opens a managed tab with the opener recorded
- [ ] Closing a tab releases its renderer process
- [ ] Walk the full edge-case list in `README.md`

## Not implemented

Nine of the ten signature features. Workspaces, Smart Tab Groups, Universal Command Center, Session
Time Machine, AI Research Assistant, Tab Relationship Map (the *data* is recorded — `relationships`
and `openerTabId` — but there is no view), Split View, Browsing Insights, Focus Mode.

Also absent: persistence of any kind, bookmarks, downloads, searchable history, keyboard shortcuts,
settings. No database — SQLite and Drizzle were planned but Phase 1 has nothing durable to store.

This is the foundation layer, and it is the layer the hackathon grades.

## Next

1. Run it on the target machine and walk the checklist above.
2. Keyboard shortcuts: Cmd/Ctrl+T, Cmd/Ctrl+W, Cmd/Ctrl+L, Alt+Arrow. Cheap, and makes the demo
   feel like software.
3. Click a history entry to jump to it. Three lines, since the marker is an index — and a strong
   answer to "what if I want to go back three pages?"
4. Only then consider a hero feature. Visual History Map is the one worth having, because it is a
   view over the data structure the assignment is about.

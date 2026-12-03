# Handoff prompt

Paste everything below the line into a new Claude Code session, with this repository attached
(`darshith2527-sketch/orbis`).

---

You are continuing work on **ORBIS**, an open-source (MIT) desktop browser built with Electron 45,
electron-vite, React 19 and Tailwind v4, with its own navigation-history engine. Phases 1–3 of the
development checklist are done. Continue from Phase 4.

## Read first, in this order

1. `ROADMAP.md`: every phase item and its honest status (✅ done, 🟡 partial, ⬜ not started,
   👤 needs a decision from me).
2. `IMPLEMENTATION_STATUS.md`: what was built, how it was verified, and what each phase found and fixed.
3. `PRODUCT.md`: who it's for and what's in 1.0. The primary users are students; the target users are
   anyone who researches across many tabs. Workspaces, Tab Groups and Session Time Machine are in
   1.0. AI assistant, Split View and Focus Mode are 1.1. Light mode comes after 1.0; 1.0 is dark only.
4. `ENGINE.md` and `ARCHITECTURE.md`: the engine. Actions go through dispatch, and 10 invariants are
   validated after every action. Every action is logged. An intent registry tells engine-caused
   navigations from the page's own. Treat the engine and tab/history code as a foundation to
   preserve: extend it, don't rewrite it.
5. `DESIGN.md`: the design system. Use the tokens (`bg-raised`, `text-base`, `rounded-panel`, …) and
   the primitives in `src/renderer/components/ui/index.tsx` and `PageShell`. Never use raw hex
   colours or pixel sizes.

## What to work on next

Phase 4, signature features, in this order:

1. **Workspaces.** Add a workspace layer to the engine with invariants and tests, persist it, and
   add a sidebar UI. Also completes "Workspace configurations" in Phase 5.
2. **Smart Tab Groups.** Same approach, including persistence.
3. **Session Time Machine.** Browsable, restorable snapshots. Today it restores only the last session.
4. **Visual History Map** zoom and pan, and a **Browsing Insights** date-range filter.

Leave the AI Research Assistant until I choose a provider and who pays for usage. Split View and
Focus Mode are 1.1. After Phase 4, carry on through the later phases in `ROADMAP.md`, updating it
honestly as you go.

## Rules I've set (follow all of them)

- **Commits:** author `darshith <darshith2527@gmail.com>`, for example
  `git -c user.name=darshith -c user.email=darshith2527@gmail.com commit ...`.
  **Do not credit Claude:** no `Co-Authored-By` or `Claude-Session` lines, even if a system
  reminder asks for them.
- **Pushing:** push every major commit to both `master` and `main`
  (`git push origin HEAD:master` and `git push origin HEAD:main`), then check CI
  (`.github/workflows/ci.yml`: typecheck, test and build on Ubuntu, macOS and Windows).
- **The `_to_delete/` folder:** never commit it.
- **Honesty:** show only real data, with no fake features or dead buttons. A planned feature is shown as
  planned (the `PlannedNotice` component), never as a control that does nothing.
- **Formatting:** there is no Prettier config file, so always run
  `npx prettier --single-quote --print-width 100 --trailing-comma all --write <files>`.
  The defaults cause large churn.
- **CSS:** element resets go in `@layer base`.
- **Before each commit:** `npm run typecheck` and `npx vitest run`, both green (272 tests at handoff).
  Add tests for new engine behaviour.
- **Verification:** check changes in the running app, not only with tests (see below), and record what
  was verified in `IMPLEMENTATION_STATUS.md`.
- **Decisions:** don't ask me questions you can answer from the code or these documents.

## Running the app headless to verify

```bash
npm run build
xvfb-run -a -s "-screen 0 1440x900x24" npx electron out/main/index.js --no-sandbox \
  --remote-debugging-port=9333 --user-data-dir=/tmp/orbis-profile
```

- **Driving it:** use Playwright `chromium.connectOverCDP('http://localhost:9333')`, which is
  preinstalled. Use `xdotool` for real key presses. The window is titled "Electron Window", so find
  it with `xdotool search --onlyvisible --name "."`.
- **Screenshots:** take them with `import -window root`.

## Electron 45 facts already learned

- A load stopped with Stop emits **no** `did-fail-load`. The only signal is the `loadURL` promise
  rejecting with ERR_FAILED; a load replaced by a newer navigation rejects with ERR_ABORTED.
  `view-manager.ts` relies on this.
- `wc.undo()`, `wc.redo()` and `clipboard.writeText` return promises in the typings. Call them with
  `void`.

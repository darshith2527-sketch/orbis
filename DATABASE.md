# ORBIS — persistence

**There is no database in this release, and that is a decision rather than an omission.**

Phase 1 has nothing durable to store. Tabs, histories and the action log are runtime state whose
purpose is to show what is happening now; a fresh launch starting from a known clean state is
actively better for a demonstration than a restored session.

The planning documents specify SQLite with Drizzle ORM, and the schema is designed — fourteen tables
covering workspaces, tabs, tab groups, history entries, navigation events, tab relationships,
bookmarks, bookmark folders, session snapshots, snapshot tabs, research notes, focus sessions,
analytics events and settings. See §13 of `ORBIS_PROJECT_CONTEXT.md`.

Two properties of the current design make adding it cheap when a feature finally needs it:

1. **The whole state is plain JSON.** `JSON.stringify(engine.getState())` round-trips, and there is a
   test asserting that a serialised session rehydrates into a valid, navigable state
   (`tests/integration/demo-sequence.test.ts`).
2. **Rehydration runs through the validator.** Stored state is untrusted input — a blob written by an
   older version, or a corrupted file, must not boot the app into an invalid state. The engine
   constructor already validates whatever initial state it is handed and records the verdict, so a
   bad blob produces a visible `ROLLED_BACK` record rather than silent corruption.

When persistence is added, it should be the smaller thing first: serialise state on commit to a
single JSON file or a one-table SQLite store, rehydrate on boot inside a try/catch, validate, and
fall back to a clean default on failure with a visible notice. The fourteen-table schema is for the
workspace and snapshot features, not for Back and Forward.

The action log should **not** be persisted: a log restored from a previous session makes the demo's
log panel confusing and proves nothing.

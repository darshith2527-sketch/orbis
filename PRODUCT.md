# ORBIS — product brief

What ORBIS is, who it is for, and what ships first. `ROADMAP.md` tracks how far each part is built.
Items marked **(proposed)** are recommendations waiting for the owner's decision; everything else
is decided.

## Identity

| | |
| --- | --- |
| Name | **ORBIS** |
| Tagline | **The web, connected.** |
| One line | A desktop browser that remembers *how* you got somewhere: every tab's path, and which tab opened which, kept, shown and searchable. |
| Design direction | Dark, quiet, precise. A violet accent on near-black; flat-topped tabs that merge into the toolbar; one accent hairline for the active tab; nothing decorative that does not carry information. Details in `DESIGN.md`. |
| Origin | Built around the hackathon problem *Browser History and Tab Cycle Engine*: a real browser whose Back/Forward and tab behaviour come from its own history engine, with 10 consistency rules checked after every action. |

The name has not been trademark-checked. Do that before spending money on a domain or launch.

## Target users and the problems ORBIS solves (proposed)

ORBIS is for people who **research across many tabs**: they open pages from pages, lose track of
where something came from, and cannot get back to it.

| Who | The problem today | What ORBIS does about it |
| --- | --- | --- |
| **Students** (primary) | An assignment means 30 tabs from searches and links. A week later they can't find the source of a quote or how they reached it. | Visual History Map and Tab Relationship Map show the path and the parent tab; History and the Command Center find any page again in a few keystrokes. |
| **Researchers** | Sources branch: one paper leads to five. Browsers keep a flat, per-tab Back list and forget the branches. | Tab relationships are recorded and drawn; Back from a page opened by a link returns to the source tab. |
| **Developers** | Docs, GitHub, Stack Overflow and localhost in one window; tabs pile up. | ⌘K finds any open tab, bookmark or past page; `localhost` and IP addresses just work in the address bar. |
| **Professionals and power users** | Several projects in one browser; each needs its own set of tabs. | Workspaces and Tab Groups (planned for the first release) keep projects apart; keyboard shortcuts for everything. |

Who ORBIS is **not** for, at first: people who need browser extensions, synced bookmarks across
devices, or a browser on their phone. ORBIS has none of those yet, and the first release will not
pretend otherwise.

## The ten signature features (decided)

1. Visual History Map
2. Workspaces
3. Smart Tab Groups
4. Universal Command Center (⌘K)
5. Session Time Machine
6. AI Research Assistant
7. Tab Relationship Map
8. Split View
9. Browsing Insights
10. Focus Mode

## Minimum viable release (proposed)

The smallest ORBIS a stranger could use every day without being let down:

- **A dependable browser:** address bar and search, Back/Forward/Reload/Stop, tabs, independent
  history per tab, error and crash recovery, permission prompts, clear browsing data, bookmarks,
  history, keyboard shortcuts, right-click menus, session restored after a restart. *(Built.)*
- **What makes it ORBIS:** Command Center, Visual History Map, Tab Relationship Map, Browsing
  Insights. *(Built; the History Map still lacks zoom and pan, Insights lacks date ranges.)*
- **Installable and safe to hand out:** a signed and notarised macOS build, automatic updates,
  a download page. *(Not yet; signing needs an Apple Developer account.)*

## First public version (1.0): what is essential (proposed)

| In 1.0 | Why |
| --- | --- |
| Everything in the MVP above | |
| Workspaces and Smart Tab Groups | They are the answer to "many projects, too many tabs", which the target users name first |
| Session Time Machine with browsable snapshots | Restoring only the last session is what every browser does |
| macOS (Apple Silicon and Intel) | Built and tested first |

| After 1.0 | Why it waits |
| --- | --- |
| AI Research Assistant (1.1) | Needs a choice of AI provider and who pays for usage, plus a privacy review of what page text leaves the machine |
| Split View, Focus Mode (1.1) | Useful, but not what the target users name first; shipping them half-built would break the "nothing fake" rule |
| Windows and Linux builds (1.x) | The code is cross-platform; each needs its own testing and, on Windows, a code-signing certificate |
| Light mode | Dark only until the design system covers both |

Rule for 1.0: **no feature ships half-built.** Anything not finished is hidden or marked "Coming
soon", never a button that does nothing.

## Decisions waiting for the owner

- Confirm the target users above (students first?).
- Confirm the 1.0 list: in particular, AI Research Assistant after 1.0.
- An Apple Developer account for signing and notarisation.
- A licence for ORBIS's own code (see `ENGINE.md`).

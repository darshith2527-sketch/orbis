# ORBIS — PROJECT CONTEXT

**Reconstructed from:** shared ChatGPT conversation "Plan Browser Engine"
(`chatgpt.com/share/6b1143eb-daf0-83e8-8678-4e70235941bd`)
**Reconstructed on:** 2026-12-03
**Status of this document:** context reconstruction complete; implementation **not** started (see §22 and §25).

---

## 0. HOW TO READ THIS DOCUMENT

Every substantive item carries a provenance tag. This is deliberate: the source conversation mixes a
user's decisions with an assistant's recommendations, and treating the second as the first is the main
way a project like this acquires requirements nobody agreed to.

| Tag | Meaning |
| --- | --- |
| `[USER]` | The user stated or chose this explicitly in the conversation. Binding. |
| `[BRIEF]` | Stated in the user's handoff brief to Claude (the extraction instruction), not in the conversation itself. Binding. |
| `[PROPOSED]` | The assistant recommended it. Plausible, well-argued, **not approved**. |
| `[BRAINSTORM]` | Raised as an idea in a list. Backlog material only. |
| `[OPEN]` | Genuinely unresolved. Flagged, not guessed. |
| `[DERIVED]` | My own inference from the above, labelled so it is never mistaken for a decision. |

---

## 1. PROJECT OVERVIEW

ORBIS is a Chromium-powered desktop web browser with its own application-level navigation-history and
tab-management engine, a workspace layer, and a set of visual and productivity features built on top.
`[USER]` `[PROPOSED]`

It exists because of a hackathon problem statement — *Browser History and Tab Cycle Engine* — that asks
for a program recreating browser Back/Forward and tab behaviour. The user chose to satisfy that
requirement inside a real browser rather than a simulator, so that the project reads as a product
rather than a data-structures exercise. `[USER]`

The single technical commitment that makes this coherent: **Chromium renders the web; our own code owns
the history and tab state.** Delegating history to Chromium would mean the assignment was not
implemented. `[USER]` — the user raised this as point 4 of the pivot discussion and it was reinforced
throughout.

---

## 2. CONVERSATION HISTORY AND EVOLUTION

The conversation runs in six distinct movements.

**1. Three hackathon problem statements pasted in.** The user pasted problem statements **2 (Browser
History and Tab Cycle Engine)**, **3 (Seat Map Booking Engine)** and **10 (Assignment Similarity
Detector)**, plus the shared Project Evaluation Guidelines. For each, the user asked the assistant to
write a *master planning prompt for Claude* — explicitly plan-first, build-second. Three such prompts
were produced. `[USER]`

**2. Clarifying what problem 2 actually is.** The user asked "so the first problem statement is
basically making a webbrowser". The assistant corrected the framing: it is a browser **simulator**, a
DSA exercise — no rendering engine, no network, no JS engine needed; "you can simply display a
simulated page containing the URL or page title." `[PROPOSED]`

**3. The pivot — the user's own idea.** The user then proposed: *"why not we make our own browsrer just
to increase the segment of the project and properly style it and add a hro feature in this"*. This is
the origin of the whole product direction, and it came from the user, not the assistant. `[USER]`

The assistant agreed, with a constraint: expand *intelligently*, build a real lightweight browser
**around** the original problem statement, and use an existing engine rather than writing a renderer.
First product sketch was named **NOVA Browser**, tagline *"Your browser. Your workspace. Your history."*,
with Electron + React + TypeScript + Chromium + SQLite + Tailwind, and one hero feature: **Visual
History Explorer**. `[PROPOSED]`

**4. Feature maximalism.** The user said *"for the hero features add all the feature you can think of"*.
The assistant produced a catalogue of **84 numbered features** across eight categories, with a
four-tier prioritisation scheme (P0 mandatory / P1 essential / P2 hero / P3 future) and a warning not
to dump all 84 into the build. `[USER]` asked; `[BRAINSTORM]` for the contents.

**5. Rename and selection.** The user rejected NOVA: *"lets not say nova get it a new name give me some
features"*. The assistant offered **ORBIS** (its top pick), PRYSM, WAYPOINT, NEXORA, FLUX, ASTRA, plus
VELTO, ARCORA, KINET, TRAIL, VYRA, LUMEN, NAVORA, TABORA, CIRRUS, ROUTE — flagged as creative
suggestions, **not trademark-checked**. It also proposed the tagline *"The web, connected."* and a
further 20 feature ideas. The user then made the decisive call:

> *"Let's define the browser as ORBIS. Design direction: Premium, minimal, futuristic. Selected
> signature features: Visual History Map, Workspaces, Smart Tab Groups, Universal Command Center,
> Session Time Machine, AI Research Assistant, Tab Relationship Map, Split View, Browsing Insights,
> Focus Mode. Develop the product identity, architecture, and implementation roadmap based on our
> previous hackathon discussion."* `[USER]`

This single message is the project's authoritative decision record: the name, the design direction, and
all ten signature features.

**6. Two handoff documents.** The assistant produced an ORBIS product-identity/architecture/roadmap
document. The user pushed back — *"that was all you wanna tell claude abt!??"* — and the assistant then
produced the much longer **ORBIS MASTER ENGINEERING HANDOFF** (15 parts), which is the most detailed
technical artifact in the conversation and the source of most of §10–§19 below. `[PROPOSED]`

**Evolution of intent, in one line:** simulator → real browser → feature-maximal browser → named,
scoped product with ten chosen features. The hackathon requirements survive unchanged at every stage.

---

## 3. ORIGINAL HACKATHON PROBLEM STATEMENT

Reproduced from the problem sheet as pasted by the user. `[USER]`

> **2. Browser History and Tab Cycle Engine**
>
> Anyone who has used a web browser knows the Back and Forward buttons and the habit of keeping many
> tabs open. This problem asks participants to recreate that behaviour in a program. The user can visit
> a page, step back, step forward, open a new tab and switch between tabs, while [each tab keeps its own
> history, and a new visit] after going back must correctly replace the old forward history. After every
> action, the program checks itself to confirm that nothing has become inconsistent.
>
> **What they have to build:**
> - Lets users visit a page, go back, go forward, open a tab and switch tabs.
> - Keeps a record of each action.
> - Checks that the browsing history and tab list remain consistent after each action.

**Project Evaluation Guidelines** (apply to all problem statements):

1. **Working Functionality** — the solution should work as expected and produce the required output.
2. **Error Handling** — the project should handle basic errors and common edge cases.
3. **Simple & Usable UI** — keep the interface simple and easy to use. **Focus more on functionality
   than design.**
4. **Input & Output** — ensure the project accepts the required inputs and displays the correct outputs.

> **Important Note:** Students must be prepared to demonstrate their working prototype and briefly
> explain their approach, implementation, and how the solution works.

**Note the tension, because it is the central strategic risk of this project** `[DERIVED]`: criterion 3
says *focus more on functionality than design*, and the evaluation sheet contains no credit for product
polish, feature count, or visual differentiation. ORBIS as specified is a ten-feature premium desktop
browser. See §20 and §25.

One line of the pasted problem statement was clipped mid-sentence in the source document (the text jumps
from "...while the" to "after going back must correctly replace the old forward history"). The bracketed
reconstruction above is marked `[DERIVED]` and is uncontroversial given the rest of the statement.

---

## 4. MANDATORY REQUIREMENTS

Non-negotiable. From the problem statement and restated in both handoff documents. `[USER]`

| # | Requirement |
| --- | --- |
| M1 | User can visit a webpage |
| M2 | User can navigate Back |
| M3 | User can navigate Forward |
| M4 | User can open a new tab |
| M5 | User can switch between tabs |
| M6 | Each tab maintains its **own independent** browsing history |
| M7 | Going Back and then visiting a new page **discards the old forward history** and replaces it with the new path |
| M8 | Every relevant user action is recorded |
| M9 | History and tab-list consistency is **validated after every action** |
| M10 | Invalid inputs and edge cases are handled |
| M11 | The UI is simple, functional and usable |
| M12 | The prototype is demonstrable, and the approach/implementation is explainable to judges |

**Hard constraint on M1–M9:** they must be satisfied by our own code. *"Do not simply rely on Chromium's
internal history implementation to claim that these requirements are complete."* `[USER]`-endorsed
principle, stated in the pivot discussion and repeated in both handoffs.

Our own components, enumerated in the conversation: Tab Manager, Navigation History Manager,
Back/Forward Controller, Forward History Replacement Logic, Consistency Validator, Action Logger.

---

## 5. FINAL PRODUCT IDENTITY

| Attribute | Value | Provenance |
| --- | --- | --- |
| Name | **ORBIS** | `[USER]` |
| Tagline | **The web, connected.** | `[BRIEF]`, proposed in conversation |
| Secondary line | *Browse beyond the ordinary.* | `[BRAINSTORM]` |
| Design direction | Premium, minimal, futuristic, desktop-first, refined and professional | `[USER]` + `[BRIEF]` |
| Core promise | Don't just browse the web — understand, organise, and revisit your digital journey | `[PROPOSED]` |
| Abandoned name | **NOVA** — must not be reintroduced | `[USER]` |

**Product definition.** A Chromium-powered desktop browser with its own navigation-history engine,
tab-management system, and workspace layer. Positioned against conventional browsers, which organise
browsing around individual tabs and a chronological history list. `[PROPOSED]`

**Three organising concepts** — the conceptual spine of the product, and the reason the ten features are
meant to feel like one system rather than ten utilities: `[PROPOSED]`

- **Journey** — understand how you moved between webpages (Visual History Map).
- **Workspace** — organise browsing around what you are trying to accomplish (Workspaces, Tab Groups).
- **Memory** — revisit previous sessions, pages and research (Session Time Machine, Insights).

**Brand personality.** Calm, precise, intelligent. Minimal rather than visually noisy. Powerful without
being complicated. Futuristic without excessive animation. Trustworthy and privacy-conscious.
`[PROPOSED]`

**Differentiation from an ordinary browser.** `[PROPOSED]` Conventional browsers keep history as a flat
chronological list and tabs as a flat strip. ORBIS records the *navigation relationships* between pages
and the *parent-child relationships* between tabs, makes both visually explorable, and scopes tabs,
groups, bookmarks and sessions to a workspace rather than to a window.

---

## 6. TARGET USERS

`[PROPOSED]`

| User | What ORBIS helps with |
| --- | --- |
| Students | Research, assignments, documentation |
| Developers | Documentation, GitHub, debugging |
| Researchers | Connecting sources and organising findings |
| Professionals | Multiple projects and browsing workspaces |
| Power users | Advanced navigation and tab control |

A thirteenth audience is unstated but decisive `[DERIVED]`: **the hackathon evaluator**, who has a few
minutes and a four-item rubric. §19 is written for that reader.

---

## 7. COMPLETE FEATURE INVENTORY

The full catalogue, preserved as a product backlog. Nothing here is dropped for not having been
selected. Numbering 1–84 is the conversation's own; 85–104 come from the later ORBIS-rename message.
All `[BRAINSTORM]` unless marked.

### A. Visual history and navigation exploration

1. **Visual History Explorer / Visual History Map** — interactive graph of visited pages and navigation paths. *Selected* `[USER]`
2. **Timeline History** — chronological history with date and time
3. **Tab Recovery** — restore recently closed tabs and windows
4. **History Branching** — see how navigation paths change after going Back and visiting a new page

Plus: searchable history; filter by domain; filter by date/time; clear individual entries; clear by date
range; reopen an entire session; navigate directly to a previous entry; bookmark a history entry; export
history; visual comparison of navigation paths; history statistics; most-visited sites; daily/weekly
activity.

### B. Tab management and tab relationships

5. **Vertical Tabs** — sidebar-based tab navigation
6. **Tab Groups** — group by project, topic or category. *Selected as Smart Tab Groups* `[USER]`
7. **Tab Overview** — visual grid of all open tabs
8. **Split View** — two websites simultaneously. *Selected* `[USER]`

Plus: duplicate tab; pin tab; rename tab; drag-and-drop rearrangement; drag between groups; close tabs
to the right; close other tabs; mute tab; search open tabs; tab keyboard shortcuts; activity indicators;
automatic grouping; tab suspension for inactive pages; memory-usage indicators; recently-closed manager;
multiple windows; restore window layouts; custom tab colours; tab limits and organisation rules.

### C. Productivity, bookmarks and reading tools

9. **Smart Bookmarks** — collections
10. **Reading List** — save articles for later
11. **Website Notes** — attach notes to individual sites
12. **Download Manager** — track, pause, manage downloads

Plus: quick bookmarks; bookmark folders; bookmark search; website screenshots; offline save; page
annotations; custom shortcuts; clipboard history for URLs; built-in calculator; quick search panel;
recently-visited shortcuts; website collections; focus mode; Pomodoro timer; custom start page;
frequently-visited dashboard.

### D. Intelligence and AI

13. AI Webpage Summarizer
14. AI Browser Assistant — ask questions about the current page
15. Smart Search — natural language
16. Page Comparison — compare information across two sites
17. Contextual Search — select text, get explanations
18. Reading Assistant — simplify difficult content
19. Automatic Tab Categorization
20. Duplicate Content Detection
21. **Browsing Insights** — summarise browsing patterns. *Selected* `[USER]`
22. Smart Bookmark Suggestions
23. Page Translation
24. **Research Mode** — collect pages, notes and references into one workspace. *Selected as AI Research Assistant* `[USER]`
25. AI History Search — find a past page by description rather than URL

Constraint carried from the conversation: *"AI features should be optional and should not require sending
browsing data to external services without user consent."* `[PROPOSED]`

### E. Privacy and security

26–43: private browsing windows; clear cookies and browsing data; website permission manager;
camera/microphone permission controls; location permission controls; pop-up blocking; third-party
tracker protection; HTTPS security indicators; download safety warnings; certificate information; clear
history on exit; site-specific data management; Do Not Track; safe external-link handling; session
privacy controls; secure application storage; protection against malicious navigation; configurable
content blocking.

Explicit prohibition from the conversation: *"Do not implement your own password manager or claim
production-grade security without a proper security design."* `[PROPOSED]`

### F. Personalization and customization

44–60: dark mode; light mode; custom themes; custom accent colours; custom wallpapers; animated
backgrounds; custom startup page; custom search engine; custom toolbar arrangement; hide/show sidebar;
compact and comfortable tab layouts; custom fonts; adjustable UI density; custom keyboard shortcuts;
custom mouse gestures; full-screen browsing; minimal distraction mode.

### G. Developer and power-user tools

61–77: command palette (VS Code–style — became the Universal Command Center); global keyboard shortcuts;
quick URL switching; search across bookmarks/tabs/history; devtools integration; responsive device
preview; source inspection; custom user-agent; import/export bookmarks; import/export settings; multiple
profiles; per-profile history; session snapshots; custom homepage shortcuts; per-site zoom; custom search
shortcuts; keyboard-only tab navigation.

### H. Identity features — flagged in the conversation as the distinctive ones

78. **Browsing Knowledge Graph** — connect related sites into a visual research map
79. **Command Center** — one interface over tabs, history, bookmarks, downloads, settings. *Selected as Universal Command Center* `[USER]`
80. **Workspaces** — separate environments for coding, research, study, entertainment. *Selected* `[USER]`
81. **Browsing Analytics** — time spent, patterns, productivity. *Selected as Browsing Insights* `[USER]`
82. **Time Machine** — snapshots of tabs and workspaces, restore a previous session. *Selected as Session Time Machine* `[USER]`
83. **Tab Relationship Map** — which tabs were opened from which. *Selected* `[USER]`
84. **Focus Sessions** — restrict distractions, organise tabs around a task. *Selected as Focus Mode* `[USER]`

### I. Additional ideas from the rename message

85. History Time Machine — recover a navigation path *including branches created after going Back*
86. Session Snapshots
87. Smart Bookmarks with notes, tags, categories, collections
88. Duplicate Tab Detector — detect repeats, offer to consolidate
89. Website Memory — remember where you left off on supported sites
90. Browsing Collections — related sites, notes and pages in one research folder
91. Command Shortcuts — browser actions via natural language or keyboard
92. Download Manager organised by type, date, project
93. Privacy Dashboard — permissions, cookies, browsing data
94. Smart Search Across Everything — titles, URLs, bookmarks, notes, history
95. Tab Sleep — suspend inactive tabs to reduce memory

(96–104: the remaining names and framings in that message are captured above under A–H; no distinct
features were lost.)

### Prioritisation scheme

Agreed in the conversation as the way to handle a backlog this size: `[PROPOSED]`

| Tier | Meaning |
| --- | --- |
| **P0** | Original hackathon requirements + real browsing (product foundation) |
| **P1** | Essential browser functionality for everyday use |
| **P2** | Hero features / product differentiators |
| **P3** | Future roadmap and advanced capabilities |

Explicit caveat recorded: *"P0, P1, P2, and P3 are engineering priorities, not a promise that all
features will be production-ready in the first hackathon release."*

---

## 8. THE TEN SELECTED SIGNATURE FEATURES

All ten are `[USER]`-selected. The per-feature priority column is `[PROPOSED]`.

### 8.1 Visual History Map — P1, primary differentiator

**Function.** A graph of visited pages where nodes are pages or navigation entries and edges are actual
recorded navigation relationships. The current page is visually distinguished. Clicking a node opens that
page or history entry. Supports search, filtering by workspace/domain/time, zoom and pan, and a readable
list-or-timeline alternative view.

**Engine relationship.** Reads directly from the custom navigation engine's recorded history and
navigation events. It is a *view over the assignment's own data structure* — which is precisely why it is
the right hero feature for this hackathon `[DERIVED]`: it makes M6 and M7 visible rather than asserted.

**Data required.** `HistoryEntry` (id, url, title, timestamp, navigation type, parent entry reference),
`NavigationEvent`.

**Depends on.** Navigation engine (hard), Workspaces (for filtering), HistoryGraphService.

**Working implementation means.** The graph must represent genuinely recorded navigation events. *"Do not
create fake connections based solely on page similarity."* It must render large histories without drawing
every node at once, and show a real empty state.

### 8.2 Workspaces — P1

**Function.** Separate environments (e.g. Development, College, Research, Personal), each with its own
tabs, tab groups, bookmarks and session snapshots. Create, rename, delete, switch, restore, persist.

**Data required.** `Workspace` (id, name, colour, created). Every `Tab`, `TabGroup`, `Bookmark` and
`SessionSnapshot` carries a `workspaceId`.

**Depends on.** Persistence layer (hard), TabService.

**Working implementation means.** Workspace state persists across restart; cross-workspace data
corruption is prevented. `[OPEN]` — *what happens when a workspace containing open tabs is deleted* was
raised in the conversation and never answered.

### 8.3 Smart Tab Groups — P1

**Function.** Create, rename, colour, collapse/expand groups; add/remove tabs; move tabs between groups;
persist group state; optional automatic grouping *suggestions*.

**Working implementation means.** Automatic grouping uses understandable signals — domain, page title,
explicit user context — not opaque classification. **Tabs are never moved automatically without user
consent.**

### 8.4 Universal Command Center — P1

**Function.** Keyboard-driven (Cmd/Ctrl+K) interface to search open tabs, history, bookmarks and
workspaces, and to execute browser commands: create/close tab, switch workspace, open Visual History,
create a snapshot, change settings.

**Working implementation means.** Built as a **reusable command registry**, not a pile of hardcoded
conditionals. Fuzzy search, keyboard navigation, recent commands, categorised results, accessible focus
behaviour, real empty and error states.

**Depends on.** Nearly every other service — it is the feature that makes the others discoverable, and
therefore should be built *after* the things it searches `[DERIVED]`.

### 8.5 Session Time Machine — P2

**Function.** Save named session snapshots; list, rename, delete them; restore tabs in order along with
workspace and tab-group relationships; handle pages that are no longer available.

**Critical distinction recorded in the conversation.** *A session snapshot is not browsing history.*
History records navigation events; a snapshot records a restorable state of the browser at a moment.
They are different tables and different concepts.

**Honesty constraint.** A snapshot restores browsing *state*. It does not restore the internal state of
dynamic websites, and *"do not claim to restore authenticated sessions or website state unless that
behavior is actually supported."*

### 8.6 AI Research Assistant — P3

**Function.** Summarise selected pages, extract key points, compare pages, generate structured research
notes linked to their sources, display source references, let the user choose what is processed.

**Architecture.** Provider-independent service with a configurable provider. Secure key handling, no
hardcoded keys, explicit user consent, clear disclosure when page content leaves the machine, error and
rate-limit handling, and graceful behaviour when no API key is configured. **The browser must not depend
on AI availability.**

**Why it is last.** External integration plus the highest privacy complexity, and nothing else depends
on it.

### 8.7 Tab Relationship Map — P2

**Function.** A tree or graph of which tab opened which other tab, with timestamps, workspace and current
status.

**Data required.** `TabRelationship` (parent tab, child tab, created), `Tab.openerTabId`.

**⚠ THE DISTINCTION THAT MUST NOT BE COLLAPSED.** Called out twice in the conversation and again in the
user's brief:

| | Represents | Node | Edge |
| --- | --- | --- | --- |
| **Visual History Map** | Navigation between **pages** | A page / history entry | "navigated from → to" |
| **Tab Relationship Map** | Parent-child between **tabs** | A tab | "this tab was opened from that tab" |

They may share rendering infrastructure. Their data and their meaning differ. Merging them destroys both.

### 8.8 Split View — P2

**Function.** Two live webpages side by side, independently navigable, with clear active-pane indication,
pane swap, close-one-pane, return to single view, and resize handling. Correct tab and history context
preserved per pane.

**Working implementation means.** *"Do not simulate Split View with static images or iframes when actual
Chromium views are required."*

### 8.9 Browsing Insights — P2

**Function.** Locally calculated statistics: most-visited domains, pages visited, sessions, workspace
activity, activity over time, frequently revisited pages. With filtering and privacy controls.

**Honesty constraint.** *"Do not claim to calculate accurate time-on-site unless the measurement is
implemented and its limitations are clear."*

### 8.10 Focus Mode — P2

**Function.** Activate/deactivate; optional configurable focus timer; minimise distracting browser
chrome; reading-friendly layout; preserve essential navigation; save completed focus-session records.
No intrusive notifications. Relatively isolated from the other features.

### How the ten are meant to interconnect

The conversation is emphatic that these are one system, not ten mini-apps. The worked example: you browse
documentation in a **Development workspace**; **Smart Tab Groups** organises the related pages; **Tab
Relationship Map** shows how you opened them; **Visual History Map** shows the journey; **AI Research
Assistant** summarises; **Session Time Machine** saves the session; **Browsing Insights** records the
activity; **Focus Mode** helps you read; **Universal Command Center** makes all of it searchable.

### Minimum impressive release

If time runs short, the conversation's own recommendation: real browsing + custom history and tab engine
+ Workspaces + Visual History Map + Universal Command Center + session restoration. `[PROPOSED]`

---

## 9. UI/UX DESIGN DIRECTION

Premium, minimal, futuristic, desktop-first. `[USER]`

### Visual identity `[PROPOSED]`

| Element | Direction |
| --- | --- |
| Primary background | Graphite / near-black |
| Surface | Slightly lighter charcoal |
| Accent | Soft violet or electric blue |
| Typography | Inter or Geist |
| Borders | Thin, low-contrast |
| Corner radius | 8–14 px |
| Animation | Subtle, smooth, purposeful |
| Icons | Consistent Lucide-style line icons |

Stated anti-pattern: *"Avoid making every element glow, animate, or use gradients. The premium feel
should come from spacing, typography, consistency, and interaction quality."*

### Layout — three parts plus an optional panel `[PROPOSED]`

**Left sidebar:** ORBIS branding · workspace selector · workspace list · tab groups · vertical tabs ·
bookmarks · history · Visual History · Insights · settings.

**Top navigation:** Back · Forward · Reload · address bar · Command Center · new tab · workspace
indicator.

**Main content:** live Chromium webpage · Split View when active · internal ORBIS pages.

**Optional contextual right panel (collapsible):** AI Research Assistant · notes · page details · tab
relationships. Must collapse, to preserve webpage space.

### Internal pages to design

New Tab / Start Page · Visual History · Workspaces · Browsing Insights · Bookmarks · History · Downloads
· Settings · Session Time Machine. Consistent navigation and design across all of them.

### Interaction quality — the standard that was set explicitly

> Every visible control must do something meaningful. No fake buttons. No placeholder functionality
> presented as completed functionality. All forms validate inputs. All asynchronous operations need
> loading, success and failure states. Useful feedback for destructive actions. Keyboard accessibility.
> Appropriate contrast and visible focus indicators. Do not use excessive animations.

Light mode supported if practical, but the primary (dark) theme's quality takes precedence.

---

## 10. TECHNICAL STACK

All `[PROPOSED]`. The user never confirmed a stack; see §21 and §22.

| Layer | Technology | Responsibility |
| --- | --- | --- |
| Desktop runtime | Electron | Desktop application shell |
| Web rendering | Chromium (via Electron) | Render real websites |
| UI | React | Browser interface |
| Language | TypeScript | Application logic |
| Styling | Tailwind CSS | Design system |
| State | Zustand (or justified alternative) | UI and application state |
| Database | SQLite | Local persistent data |
| ORM | Drizzle ORM | Database access |
| Validation | Zod | Runtime validation of IPC payloads and persisted data |
| Unit/integration tests | Vitest + React Testing Library | |
| E2E tests | Playwright (or suitable Electron E2E) | Application workflows |
| Graph visualization | React Flow **or** Cytoscape.js | History and relationship maps |
| Icons | Lucide | |
| Typography | Geist or Inter | |

Standing instructions attached to the stack: use maintained, compatible versions; **verify actual package
and Electron API compatibility before installing**; introduce no unnecessary libraries; document any
significant deviation with its reason.

**React Flow vs Cytoscape.js is `[OPEN]`.** Two graph views with different scaling characteristics
(Visual History Map can grow large) make this a real decision, not a coin flip. `[DERIVED]`

---

## 11. SYSTEM ARCHITECTURE

`[PROPOSED]`

```
User
 └─> React Browser Interface (renderer)
      └─> Secure IPC Bridge / Preload
           └─> Main Application Services
                ├─> Navigation History Engine ──┐
                ├─> Tab Management Engine ──────┤
                ├─> Workspace Manager ──────────┼─> SQLite Database
                ├─> Session Manager ────────────┤
                ├─> Command Center             │
                ├─> AI Research Service        │
                └─> Analytics Service ─────────┘

      Tab Management Engine ──> Chromium Web Contents
      Navigation History Engine <──> Chromium Web Contents   (bidirectional sync)

      React Interface ──> Visual History / Tab Graph ──> Main Application Services
```

The bidirectional arrow between the navigation engine and Chromium web contents is the architecturally
interesting edge and the project's main source of subtle bugs. See §12.4.

### Three environments

**A. Main process** — application lifecycle; browser window management; Chromium web-contents management;
database access; core services; session persistence; secure IPC handling.

**B. Preload layer** — exposes a *restricted* API; defines and validates the communication boundary;
never exposes arbitrary Node.js access to web content.

**C. React renderer** — browser interface; internal application pages; workspace UI; tab management UI;
graph visualisations; Command Center; settings and productivity features.

### Service boundaries

From the architecture document (11 services) and expanded in the master handoff (19):

`NavigationService` · `TabService` · `WorkspaceService` · `TabGroupService` · `HistoryService` ·
`HistoryGraphService` · `TabRelationshipService` · `SessionService` · `SnapshotService` ·
`BookmarkService` · `CommandService` · `SearchService` · `AIResearchService` · `AnalyticsService` ·
`FocusService` · `DownloadService` · `PersistenceService` · `SettingsService` · `PermissionService`

Rules attached: services have clear single responsibilities; **no application logic inside React
components**; no single enormous file controlling the application; the UI must not directly manipulate
Chromium objects or write arbitrary database queries.

`[DERIVED]` Nineteen services before a line of code exists is a plan to spend the first day creating empty
files. Phase 0/1 needs roughly four — Navigation, Tab, Persistence, Validation — with the rest introduced
when the feature that needs them is built. The conversation's own project-structure note agrees: *"This
is a starting point, not a requirement to create empty folders for every conceivable service."*

---

## 12. THE CUSTOM BROWSER ENGINE

The most important technical component, and the only one the hackathon actually grades.

### 12.1 Data model

```ts
type HistoryEntry = {
  id: string;
  tabId: string;
  url: string;
  title: string;
  visitedAt: number;        // or `timestamp`
  navigationType: string;   // address bar | link | redirect | reload | back/forward | same-document
  parentEntryId?: string;
  metadata?: Record<string, unknown>;
};

type TabState = {
  id: string;
  workspaceId: string;
  groupId?: string;
  currentUrl: string;
  title: string;
  history: HistoryEntry[];
  currentIndex: number;     // the marker
  isLoading: boolean;
  isPinned: boolean;
  isMuted: boolean;
  openerTabId?: string;     // feeds the Tab Relationship Map
  createdAt: number;
};
```

The shape is `[PROPOSED]`; the conversation says to refine it against real implementation needs.

**Chosen structure: an ordered `history` array plus an integer `currentIndex`.** This matches the
array-plus-index model rather than a two-stack model, and the conversation's own worked example is
expressed in those terms.

### 12.2 Navigation API

`navigate(url)` · `goBack()` · `goForward()` · `reload()` · `stop()` · `canGoBack()` · `canGoForward()` ·
`getCurrentEntry()` · `getTabHistory()`

### 12.3 Navigation rules

1. Navigating to a new URL appends a history entry.
2. Back decrements the current index; Forward increments it.
3. **Navigating to a new URL after going Back removes the active forward branch.**
4. A tab must never change another tab's history.
5. Switching tabs restores the correct navigation context.
6. Invalid URLs are handled safely.
7. Failed navigations have a **deliberate** history policy.
8. Redirects must not create confusing duplicate entries.
9. Reload must **not** create a new history entry.
10. Same-document navigation is handled deliberately.
11. Closing a tab cleans up both its browser resources and its state.

### 12.4 Forward-history replacement — the worked example

From the conversation, in its own notation:

```
Starting history:   A → B → C          current = C

User presses Back:  A → B → C          current = B

User visits D:      A → B → D          current = D
                            ↑
                    C discarded — no longer reachable via Forward
```

In the array-plus-index model: `history = history.slice(0, currentIndex + 1).concat(newEntry)`, then
`currentIndex = history.length - 1`.

**This behaviour must hold under every navigation source, not just the address bar.** Enumerated in the
conversation: a website redirects · the user clicks a link within a page · a page reloads · a new tab
opens · the user switches tabs · a navigation fails · the user uses Back/Forward controls.

### 12.5 Chromium synchronization — the hard part

> *"Do not assume that every navigation originates from the address bar. Synchronize the custom engine
> with Chromium navigation events and define precisely how redirects, reloads, same-document navigation,
> and failed navigation affect the history model."*

Navigation sources to distinguish: address-bar navigation · link navigation · redirects · Back/Forward
navigation · reload · same-document navigation · popup-created tabs.

> *"Prevent feedback loops in which a programmatic history operation is accidentally interpreted as a
> fresh user navigation."*

`[DERIVED]` This is the single highest-risk mechanism in ORBIS. When our engine calls Back, it drives
Chromium; Chromium then emits a navigation event; if that event is treated as a new user navigation, the
engine appends an entry and truncates the forward branch — silently destroying the exact behaviour M7
requires. It needs an explicit origin-tagging scheme (every programmatic navigation carries a correlation
token the event handler recognises and ignores), designed before Phase 1 rather than debugged during it.
`[OPEN]` — no such mechanism was specified in the conversation.

### 12.6 Consistency validator

Must check:

- Every tab has valid history state
- Current index is valid (in bounds)
- No invalid entries exist
- Tab IDs are unique
- Workspace references are valid
- Group references are valid
- Forward-history rules are respected
- An active tab exists when tabs are present
- Closed tabs do not retain live browser resources
- Tab relationships reference valid records

Runs after state-changing operations. Exposes useful diagnostics in development mode. *"Do not silently
ignore inconsistencies."*

### 12.7 Action logging

Event types named in the conversation: `TAB_CREATED` · `TAB_CLOSED` · `TAB_SWITCHED` · `NAVIGATED` ·
`BACK` · `FORWARD` · `RELOADED` · `NAVIGATION_FAILED` · `WORKSPACE_CREATED` · `TAB_GROUP_CREATED` ·
`SNAPSHOT_SAVED` · `SNAPSHOT_RESTORED`.

Consistent event schema. *"Avoid storing unnecessary sensitive information in logs"* — a browser's action
log contains URLs, which are sensitive.

---

## 13. DATA MODELS AND DATABASE DESIGN

SQLite, local-first. `[PROPOSED]`

```
WORKSPACE ||--o{ TAB : contains
WORKSPACE ||--o{ TAB_GROUP : organizes
TAB_GROUP ||--o{ TAB : groups
TAB ||--o{ HISTORY_ENTRY : records
TAB ||--o{ TAB_RELATIONSHIP : creates
WORKSPACE ||--o{ SESSION_SNAPSHOT : saves
SESSION_SNAPSHOT ||--o{ SNAPSHOT_TAB : contains
HISTORY_ENTRY ||--o{ RESEARCH_NOTE : references
WORKSPACE ||--o{ BOOKMARK : contains
```

### Tables

`workspaces` · `tabs` · `tab_groups` · `history_entries` · `navigation_events` · `tab_relationships` ·
`bookmarks` · `bookmark_folders` · `session_snapshots` · `snapshot_tabs` · `research_notes` ·
`focus_sessions` · `analytics_events` · `settings`

### Entity summary

| Entity | Key fields |
| --- | --- |
| **Workspace** | id, name, colour, created |
| **Tab** | workspace, group, url, title, active state, pinned, muted, openerTabId |
| **TabGroup** | name, colour, workspace |
| **HistoryEntry** | url, title, timestamp, navigation relationship, tabId |
| **NavigationEvent** | event type, source, timestamp — distinct from HistoryEntry |
| **TabRelationship** | parent tab, child tab, created |
| **Bookmark** | url, title, folder, workspace |
| **BookmarkFolder** | name, parent, workspace |
| **SessionSnapshot** | timestamp, workspace, saved state, name |
| **SnapshotTab** | url, title, order, group, restoration metadata |
| **ResearchNote** | content, associated page |
| **FocusSession** | start, end, duration |
| **AnalyticsEvent** | event type, timestamp |
| **Settings** | key/value application preferences |

### Requirements

Stable identifiers — *"use stable IDs rather than relying on array positions."* Foreign keys. Useful
indexes. Migrations and schema versioning. Transactions for multi-record operations. Consistent
timestamps. Data validation. Recovery from incomplete writes where practical. No duplicated state without
a reason.

### The four-way state distinction — important and easy to get wrong

Every important piece of browser state must have **one** declared source of truth, chosen from:

1. **Runtime state** — in memory, dies with the process
2. **Persisted state** — in SQLite, survives restart
3. **Chromium-owned state** — Chromium's own navigation history, cookies, cache
4. **Application-owned state** — our history model, tabs, workspaces

`[DERIVED]` Where 3 and 4 overlap is where this project lives, and the overlap must be resolved by
declaration, not by whichever code ran last.

---

## 14. SERVICE RESPONSIBILITIES

| Service | Responsibility |
| --- | --- |
| NavigationService | Back, Forward, visit, reload, per-tab history |
| TabService | Tab lifecycle and switching |
| WorkspaceService | Workspace creation, switching, organisation |
| TabGroupService | Grouping and organisation |
| HistoryService | History records and queries |
| HistoryGraphService | Visual navigation graph construction |
| TabRelationshipService | Tab opener relationships |
| SessionService / SnapshotService | Snapshots and restoration |
| BookmarkService | Bookmarks and folders |
| CommandService / SearchService | Command registry, search and execution |
| AIResearchService | Summaries, comparisons, notes |
| AnalyticsService | Browsing statistics |
| FocusService | Focus sessions and preferences |
| DownloadService | Downloads |
| PersistenceService | Database access |
| SettingsService | Application preferences |
| PermissionService | Website permissions |

---

## 15. ELECTRON SECURITY ARCHITECTURE

Treated in the conversation as a **core requirement, not a finishing task** — a browser carries higher
security responsibility than an ordinary desktop app. `[PROPOSED]`

- Context isolation **enabled**
- Node.js integration **disabled** for untrusted web content / webpage renderers
- A **restricted** preload API — never arbitrary Node access
- **Validate every IPC message** (this is what Zod is for)
- Separate trusted application UI from arbitrary websites
- Apply navigation and window-opening controls
- Never expose filesystem access to arbitrary webpages
- Protect local application data
- Avoid logging sensitive page content unnecessarily
- Provide a way to clear browsing data
- Treat AI processing as opt-in; disclose when page content is sent externally

### Deprecated-API warning — carried twice, verbatim-in-substance

> *"Electron's WebContentsView or an appropriate Chromium-based view architecture should be evaluated for
> embedding actual webpages. Avoid casually relying on deprecated Electron BrowserView or insecure webview
> configurations."*

> *"Investigate current Electron APIs and use supported, maintained APIs. Avoid deprecated approaches such
> as BrowserView where a better-supported alternative exists."*

> *"Do not enable unsafe web preferences just to make implementation easier."*

**Action required before Phase 1** `[OPEN]`: verify, against the Electron version actually installed,
whether `WebContentsView` is the supported embedding API and what its lifecycle and resize semantics are.
The conversation explicitly declines to assume this and says to check the documentation at implementation
time. My own knowledge of Electron's current API surface post-dates nothing — it must be verified against
the installed version, not recalled.

Security review surface named: Electron configuration · renderer isolation · preload API · IPC contracts ·
URL validation · external navigation · download handling · website permissions · file access · database
access · AI provider integration.

---

## 16. PRIVACY REQUIREMENTS

`[PROPOSED]`

- Local-first data architecture where practical
- Clear browsing-data controls
- No unnecessary telemetry
- **Explicit consent** before any AI processing of page content
- Transparent settings
- Avoid collecting webpage contents unless necessary
- Protect credentials and API keys; **never hardcode API keys**
- AI provider abstraction — *"don't hardwire the whole browser to one model vendor"*
- Tell users when webpage content is sent to an external service

---

## 17. TESTING STRATEGY

Tests written **throughout** development, not postponed. `[PROPOSED]`

### Unit

History index calculations · forward-history replacement · Back and Forward boundaries · tab switching ·
workspace operations · group operations · snapshot creation and restoration · command search · graph
relationship construction · input validation

### Integration

NavigationService with browser events · TabService with NavigationService · persistence operations ·
workspace restoration · tab grouping · IPC validation

### End-to-end

Application launches · a website opens · multiple tabs work · independent tab histories work · Back and
Forward work · **forward history is truncated correctly** · workspace switching works · session
restoration works · Command Center searches tabs · Visual History displays actual recorded data · Split
View shows two live pages

### Edge cases

Empty history · one-page history · invalid URLs · failed navigation · redirects · reload · duplicate tabs
· closed active tab · application restart · missing database · large history · unavailable websites

### The conditions that specifically close out the hackathon problem

Explicitly test: independent tab histories · Back and Forward · forward-history truncation · tab creation
and switching · closing tabs · redirects · failed navigations · reloads · application restart · history
consistency after every relevant action.

### Definition of a complete feature

A feature is complete only when: its expected behaviour is implemented; its loading, empty and error
states work; data persists where appropriate; edge cases are handled; tests cover the important
behaviour; it integrates with the other services; it introduces no security or performance regression;
its documentation is updated.

---

## 18. IMPLEMENTATION ROADMAP

Two roadmaps appear in the conversation. They agree on sequence and differ in granularity; the
seven-phase version is the later and more detailed. Both `[PROPOSED]`.

| Phase | Goal | Completion test |
| --- | --- | --- |
| **0 — Foundation** | Electron + React + TypeScript; secure preload and IPC; app state; Tailwind design system; SQLite and migrations; testing and linting; app shell | The desktop app opens, navigates between internal screens, and communicates securely with the main process |
| **1 — Core browser engine** ⚠ *hackathon-critical* | Chromium rendering; address bar; Back/Forward; reload/stop; new and close tab; tab switching; **independent per-tab history**; **forward-history replacement**; action logging; consistency validator; navigation-failure handling | **All original hackathon requirements pass**, including independent histories and forward-history replacement |
| **2 — Everyday browser** | Bookmarks; searchable history; tab pinning and closing controls; loading indicators; keyboard shortcuts; downloads; persistent tabs; session restoration; responsive layout | A user browses, closes the app, reopens it, and their previous state is restored |
| **3 — ORBIS identity** | Visual History Map; Tab Relationship Map; Smart Tab Groups; Workspaces; Universal Command Center | Users can organise work, search their browsing state, and understand their journey visually |
| **4 — Advanced productivity** | Session Time Machine; Split View; Browsing Insights; Focus Mode; workspace-specific snapshots | Users can save and restore work, compare pages, and see real insights |
| **5 — AI Research Assistant** | Summarisation; key-point extraction; multi-page comparison; research notes; source references; consent and provider config | A user selects pages and produces a useful summary with traceable sources |
| **6 — Hardening and demo** | Automated tests; navigation edge cases; database integrity; memory and performance; security review; error and empty states; UI polish; demo dataset; README and architecture docs | A **fresh installation** runs the app and completes the demo without hidden development state |

### The order discipline, stated plainly in the conversation

> *"The biggest mistake would be trying to build all ten hero features before the core browser works."*

> *"Do not start with the AI assistant, graph visualization, or animations. Start with the browser
> architecture and establish a working vertical slice: Launch application → open a website → open a
> second tab → navigate → go Back → visit a new page → validate history → switch tabs."*

> *"The first engineering milestone should be a working browser shell with the custom navigation engine,
> not a beautiful static mockup."*

### The three layers of ORBIS — what to build first vs. what it becomes

| Layer | Is | Contains |
| --- | --- | --- |
| **1 — Foundation** | A real browser | Chromium, navigation engine, independent tab histories, persistence, security |
| **2 — Identity** | An intelligent browsing workspace | Visual History, Workspaces, Tab Groups, Command Center, Session Time Machine |
| **3 — Intelligence** | A productivity and research platform | AI Research Assistant, Insights, Split View, Focus Mode |

### Per-phase working cycle

Inspect the relevant code → define the immediate objective → identify affected services and components →
implement → run relevant tests → run type checking → run linting → launch the application → verify actual
behaviour → fix errors before declaring completion → update documentation → report what is genuinely
complete.

> *"Do not mark a task complete merely because its code was written."*

### Named anti-patterns

Never: generate the whole application in one code dump · replace working code without inspection · create
fake browser functionality · hardcode demo content as real browsing data · ignore TypeScript errors ·
ignore failing tests · suppress errors to make the UI look functional · add unnecessary dependencies · put
all business logic in one file · expose unsafe Electron APIs · leave TODOs in critical functionality ·
claim features complete without verifying them · use fake loading indicators to hide nonfunctional
operations. Realistic sample data only in an explicitly labelled demo mode or in tests.

---

## 19. DEMO REQUIREMENTS

### The demo as a story, not a feature tour `[PROPOSED]`

*A developer's research journey:*

1. **Open ORBIS** — show the interface, navigate to a real website
2. **Demonstrate the original problem** — visit A → B → C, go Back to B, visit D, show that **C is gone
   from Forward history**
3. **Create a Development workspace** — open documentation, GitHub, a technical article
4. **Show Smart Tab Groups** — organise the related tabs
5. **Open Visual History Map** — show the connected journey
6. **Use Command Center** — find a tab and execute an action without menus
7. **Save a session snapshot** — change the session, then restore it
8. **Finish with AI research** — summarise a set of pages

Step 2 is the one the rubric grades. It should be unmissable and ideally reproducible on demand.
`[DERIVED]`

### The first milestone worth judging — the user's own stated bar

> *"Can ORBIS open real websites, manage independent tabs, and correctly implement the Back → new
> navigation → discarded Forward history behavior? If that works, we're building the right thing."*

### Required documentation

| File | Contents |
| --- | --- |
| `README.md` | Product description, screenshots, features, requirements, installation, development, build and packaging, troubleshooting |
| `ARCHITECTURE.md` | System architecture, process boundaries, service responsibilities, data flow, navigation engine, state management |
| `DATABASE.md` | Schema, relationships, migrations, persistence rules |
| `SECURITY.md` | Electron security configuration, IPC boundaries, website isolation, AI privacy, known limitations |
| `IMPLEMENTATION_STATUS.md` | Completed, in progress, pending, known bugs, test results, next milestone |

> *"Do not create documentation that claims functionality exists when it does not."*

---

## 20. RISKS AND TECHNICAL CHALLENGES

From the conversation `[PROPOSED]`, with two additions of my own marked `[DERIVED]`.

| Risk | Mitigation |
| --- | --- |
| Chromium history diverges from our custom history | Central navigation service and strict event synchronisation |
| Too many tabs consume memory | Tab lifecycle management, carefully tested suspension |
| Session restore becomes unreliable | Versioned snapshots and validation on restore |
| The graph becomes visually overwhelming | Filtering, clustering, pagination |
| AI increases privacy risk | Explicit opt-in and provider abstraction |
| Too many features delay delivery | Strict phase gates and feature flags |
| Electron security weaknesses | Isolated renderer, restricted IPC, secure navigation controls |
| Database state becomes inconsistent | Transactions, schema constraints, integrity checks |
| **Programmatic-navigation feedback loop silently breaks M7** | `[DERIVED]` Origin-tagging every navigation with a correlation token; an event the engine caused must never be read as a user navigation. Design before Phase 1. |
| **Scope vs. rubric mismatch** | `[DERIVED]` The rubric has four criteria, none of which reward feature count, and says to prioritise functionality over design. A ten-feature browser can score *worse* than a small correct one if Phase 1 is not demonstrably complete. Phase gates are the mitigation; see §25. |

---

## 21. DECISION REGISTER

| Topic | Earlier discussion | Final decision | Reason | Status |
| --- | --- | --- | --- | --- |
| Product name | NOVA Browser | **ORBIS** | User rejected NOVA; chose ORBIS from a list of 16 candidates | **Decided** `[USER]` |
| Tagline | *Your browser. Your workspace. Your history.* (NOVA) | **The web, connected.** | Carried into the user's brief | **Decided** `[USER]`/`[BRIEF]` |
| Project type | Browser simulator (DSA exercise) | **Real Chromium desktop browser** | User's own proposal, to raise the project's ceiling | **Decided** `[USER]` |
| Rendering engine | Write our own renderer (never seriously entertained) | **Chromium via Electron** | Writing a renderer is out of scope for a hackathon | **Decided** `[USER]` |
| History ownership | Let Chromium's history serve as the implementation | **Our own navigation/tab engine; Chromium renders only** | Chromium's history would mean the assignment is not implemented | **Decided** `[USER]` |
| Design direction | Four options offered (premium/minimal, dark+developer, clean+productivity, bold+experimental) | **Premium, minimal, futuristic** | User chose directly | **Decided** `[USER]` |
| Hero feature count | One (Visual History Explorer) → 84 brainstormed → 10 selected | **The ten named features** | User selected all ten explicitly | **Decided** `[USER]` |
| Primary differentiator | Several candidates | **Visual History Map** | Recommended as *the* signature feature, not a sidebar item | **Decided** (recommendation, consistent with user's ordering) |
| Visual History Map vs Tab Relationship Map | Risk of merging them | **Two distinct features, distinct data** | Page-navigation graph ≠ tab-creation graph | **Decided** `[USER]`/`[BRIEF]` |
| Platform | Desktop app vs browser-simulating web app | **Desktop** | Real browsing requires a desktop runtime | **Decided** (recommended; consistent with the pivot) |
| Desktop framework | Electron | Electron | Gives Chromium without writing a renderer | **Proposed, not confirmed** `[PROPOSED]` |
| Database | SQLite / PostgreSQL / none | SQLite + Drizzle | Desktop-first, local-only application | **Proposed, not confirmed** `[PROPOSED]` |
| State management | Zustand "or another justified library" | Zustand | Light, suits Electron renderer | **Proposed, not confirmed** `[PROPOSED]` |
| Graph library | React Flow **or** Cytoscape.js | — | Never resolved | **UNRESOLVED** `[OPEN]` |
| Chromium embedding API | `WebContentsView` vs deprecated `BrowserView` vs `<webview>` | "Verify against the installed Electron version" | Deliberately deferred to implementation time | **UNRESOLVED by instruction** `[OPEN]` |
| Which hackathon problem is being entered | Three problem statements planned (2, 3, 10) | — | Never stated | **UNRESOLVED** `[OPEN]` |
| Earlier plan for the same problem (array+index simulator, *TabTrail*) | A full frontend-only blueprint was produced earlier today | — | Relationship to ORBIS never stated | **UNRESOLVED** `[OPEN]` — see §25 |
| Deleting a workspace that contains open tabs | Raised as a question | — | Never answered | **UNRESOLVED** `[OPEN]` |
| Failed-navigation history policy | "Must have a deliberate policy" | — | Policy never chosen | **UNRESOLVED** `[OPEN]` |
| AI provider | "Configurable, provider-independent" | No provider chosen | Deliberately abstracted | **Open by design** |
| Password manager | — | **Will not be built** | Explicitly prohibited | **Decided** `[PROPOSED]`, uncontested |

---

## 22. UNRESOLVED QUESTIONS

Flagged rather than guessed, per the extraction rules.

1. **Which problem statement is the actual hackathon entry?** Three were planned in full (2 — Browser
   History and Tab Cycle Engine; 3 — Seat Map Booking Engine; 10 — Assignment Similarity Detector). ORBIS
   answers #2. Nothing in the conversation says #2 was chosen over the others.
2. **How does ORBIS relate to the earlier plan for the same problem?** A complete frontend-only blueprint
   (React + TypeScript, array+index, no backend, no database — *TabTrail*) was produced for problem
   statement 2 before this conversation was shared. ORBIS is a different answer to the same assignment.
   One is the entry and the other is a fallback, or one is dead. This is the most consequential open
   question. See §25.
3. **Deadline and team size.** Never stated. The gap between "ship Phase 1" and "ship Phases 0–6" is
   weeks of work; without a date, no phase gate can be set.
4. **Graph library:** React Flow or Cytoscape.js.
5. **Chromium embedding API** for the installed Electron version — must be verified, not recalled.
6. **Programmatic-navigation feedback-loop prevention** — no mechanism specified. `[DERIVED]` as a gap.
7. **Failed-navigation history policy** — append a failed entry, or leave history untouched?
8. **Deleting a workspace with open tabs** — close them, move them, or refuse?
9. **Same-document navigation policy** — does an in-page anchor change create a history entry?
10. **Is a written submission required** alongside the live demo (report, deck, recording)?
11. **Demo machine** — the user's own, or one provided? Decides whether a packaged build is mandatory.
12. **Trademark.** ORBIS was offered as a creative suggestion and explicitly **not** trademark-checked.
    Fine for a hackathon; a real blocker if the project is ever published.

---

## 23. EXPLICITLY DEFERRED FEATURES

In the backlog, not in the first release. Not forgotten — the conversation's instruction was to maintain
the complete catalogue.

- Everything in §7 categories C–G not named among the ten (approximately 70 features)
- Multiple browser profiles and per-profile history
- Private browsing windows
- Full tracker protection and content blocking
- Password manager — **permanently excluded**, not deferred
- Page translation
- Developer tools integration, device preview, source inspection
- Import/export of bookmarks and settings
- Mouse gestures, custom themes beyond dark/light, wallpapers, animated backgrounds
- Tab Sleep / suspension (noted as needing careful testing)
- Browsing Knowledge Graph (distinct from both selected maps)
- Website Memory (resume position on supported sites)
- Offline page saving, annotations, built-in calculator
- Multiple windows and window-layout restoration

---

## 24. DEFINITION OF DONE

ORBIS is not finished because it launches, and not because the interface looks good.

**Hackathon-critical (must hold, or the assignment is not solved):**

- [ ] Launches reliably as a desktop application
- [ ] Browses **real** websites
- [ ] Maintains **independent per-tab** histories
- [ ] Back and Forward work, including at both boundaries
- [ ] **Correctly discards forward history** after a new navigation from an earlier position
- [ ] Records relevant browsing actions
- [ ] Validates history and tab consistency after every relevant action
- [ ] Manages multiple tabs: create, close, switch
- [ ] Handles invalid input, failed navigation, redirects, reload, application restart
- [ ] Follows a secure Electron architecture (context isolation on, node integration off, restricted preload, validated IPC)
- [ ] Passes the relevant automated tests
- [ ] Has a clear README and setup instructions
- [ ] The demo runs from a **fresh installation** with no hidden development state

**Product-complete (the full ORBIS vision):**

- [ ] Persistent workspaces
- [ ] Smart tab groups
- [ ] A real Visual History Map, drawn from recorded navigation events
- [ ] A real Tab Relationship Map, distinct from the above
- [ ] Command Center search and command execution
- [ ] Session snapshots saved and restored
- [ ] Functional Split View with two live Chromium views
- [ ] Browsing insights computed from actual data
- [ ] Focus Mode
- [ ] AI Research Assistant when properly configured
- [ ] A coherent, polished interface with no fake controls

> *"If any item is incomplete, state that honestly."*

---

## 25. COMPLETENESS AUDIT

### What was read

| Item | Status |
| --- | --- |
| Share link accessible | ✅ Yes — rendered in a browser; a plain fetch returns only a JavaScript shell |
| Total content retrieved | **137,448 characters, 6,080 lines** |
| Portion read | **100%** — first message to last, including the closing assistant turn |
| Verified end of conversation | ✅ Reached ("ChatGPT is AI and can make mistakes." plus trailing UI suggestion chips) |

### What was NOT available

Stated plainly, as instructed:

1. **Images.** The conversation contains several embedded images or mockups (interface sketches, feature
   cards, a NOVA/ORBIS identity visual). The share page renders as text; the images appear as blank gaps.
   **Their content is unknown and nothing in this document is reconstructed from them.**
2. **Interactive widgets.** ChatGPT's inline selection cards (the name picker, design-direction picker and
   hero-feature checklist) were captured as plain option text. Which options were *clicked* is not
   recoverable from the page — but it does not matter here, because the user restated every selection in
   prose in the decisive message quoted in §2.
3. **Any conversation after the share snapshot.** If the chat continued after sharing, that is not in the
   link.

### Topic coverage checklist

| Topic | Captured | Where |
| --- | --- | --- |
| Entire conversation inspected | ✅ | §25 |
| Original problem statement | ✅ verbatim | §3 |
| Project evaluation guidelines | ✅ verbatim | §3 |
| All mandatory requirements | ✅ M1–M12 | §4 |
| Other two problem statements present in chat | ✅ noted | §2, §22 |
| Reason for building a real browser | ✅ user's own proposal, with reasoning | §2 |
| Reason for Chromium over a custom renderer | ✅ | §2, §21 |
| Chromium-renders / we-own-history principle | ✅ | §1, §4, §12 |
| NOVA → ORBIS rename | ✅ NOVA marked abandoned | §2, §5, §21 |
| Final name, tagline, design direction | ✅ | §5 |
| Premium / minimal / futuristic direction | ✅ with visual tokens | §5, §9 |
| All ten selected features | ✅ individually analysed | §8 |
| Complete feature inventory beyond the ten | ✅ ~104 items preserved | §7 |
| Selected vs. proposed vs. brainstormed distinguished | ✅ provenance tags throughout | §0 |
| Custom history engine requirements | ✅ including the A→B→C→D example | §12 |
| Visual History Map ≠ Tab Relationship Map | ✅ called out with a comparison table | §8.7 |
| Chromium event synchronization warnings | ✅ plus a flagged gap | §12.5 |
| Proposed architecture | ✅ three environments, services, diagram | §11 |
| Technology stack | ✅ with open items | §10 |
| Data models and schema | ✅ 14 tables, 13 entities | §13 |
| Electron security requirements | ✅ including deprecated-API warnings | §15 |
| Privacy requirements | ✅ | §16 |
| Testing requirements | ✅ unit / integration / E2E / edge cases | §17 |
| Implementation roadmap | ✅ both versions reconciled | §18 |
| Demo plan | ✅ | §19 |
| Risks | ✅ plus two additions | §20 |
| Contradictions and unresolved decisions | ✅ 12 open questions | §21, §22 |
| Deferred features recorded | ✅ | §23 |
| Definition of done | ✅ split hackathon-critical vs product-complete | §24 |
| **No invented user-approved decisions** | ✅ every binding item traced to a user message or the brief | §0, §21 |

### Decisions I was careful *not* to invent

- The stack is recorded as **proposed**, not approved. The user confirmed the name, the design direction
  and the ten features — nothing else. Electron, SQLite, Drizzle, Zustand, Zod, Playwright, React Flow and
  the nineteen services are all assistant recommendations.
- The feature priorities (P0–P3) are the assistant's allocation, not the user's.
- "Visual History Map is the primary differentiator" is a recommendation that the user's feature ordering
  is consistent with, but did not explicitly ratify.
- No deadline, team size, or choice among the three problem statements has been assumed.

### Environment facts relevant to implementation

- **No repository is attached to this session** and no local folder is connected. §14's instruction to
  inspect an existing project could not be carried out; there is nothing to inspect, and therefore nothing
  was overwritten.
- **This is a headless Linux cloud container.** An Electron desktop application can be scaffolded and
  type-checked here, and pure engine logic can be unit-tested here, but a real browser window cannot be
  launched and *visually verified* without a display. That matters because this project's own rules forbid
  claiming a feature works without verifying it in the running application — the one failure mode the
  conversation warns about most. Verifying ORBIS as a browser requires running it on the user's own
  machine.

---

## 26. STATE OF PLAY

**Done:** the entire shared conversation read; this context document produced; the completeness audit
above.

**Not done, and deliberately so:** implementation. Three blockers stand in front of Phase 0, and all
three are of the kind the project's own rules say to raise rather than guess at — a decision that
materially changes scope, an environment limitation, and an unresolved architectural choice.

1. **Which project is the hackathon entry — ORBIS or the earlier frontend-only plan for the same problem
   statement?** They are two different answers to assignment #2, and the second was planned in full hours
   earlier. This changes everything downstream.
2. **A desktop browser cannot be verified in this environment.** Code can be written; a browser cannot be
   watched working. Given a rubric that grades a *demonstrable working prototype*, the build should happen
   where it can be run.
3. **The rubric and the scope point in different directions.** Four criteria, one of which says *focus
   more on functionality than design*, and none of which reward feature count — against a ten-feature
   premium browser. This is survivable with hard phase gates (Phase 1 complete and demo-ready before any
   hero feature begins), and fatal without them.

**Recommended first move, once those are settled:** the vertical slice the conversation itself names —
launch the app → open a real website → open a second tab → navigate → go Back → visit a new page →
validate history → switch tabs. Nothing visual, nothing AI, no graph. When that slice is reliable, the
assignment is solved and every remaining feature has somewhere to stand.

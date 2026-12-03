# ORBIS — design system

## The idea the interface has to carry

Three words, from the product definition: **Journey**, **Workspace**, **Memory**. They shape the
layout rather than appearing as decoration.

- **Journey** — the engine inspector sits permanently beside the page, and the Visual History Map
  draws the path between pages. Browsing is shown as a path, not a list.
- **Workspace** — the left rail is organised around where you are working, not around browser
  features. The workspace identity is the first thing in it.
- **Memory** — History, Insights and the two maps are first-class destinations in the rail, not
  buried in a menu.

## One system, written down once

Every colour, size, radius, shadow and curve is a token in `src/renderer/styles/app.css`
(`@theme`). Components use the token names (`bg-raised`, `text-md`, `rounded-panel`,
`shadow-glow`), never a raw hex value or pixel size. The values come from the ORBIS mockup the
Start page and sidebar were built from. The only raw colours left are artwork: other companies'
logo colours on the Start page shortcuts, and the hero's drawn sky and mountains.

## Surface ramp

A violet-tinted near-black, layered back to front. Nothing uses a lighter surface than the thing it
sits on.

| Token | Value | Used for |
| --- | --- | --- |
| `bg` | `#0a0911` | the window, and every ORBIS page |
| `surface` | `#0d0c14` | chrome: sidebar, tab strip, toolbar, inspector |
| `raised` | `#13111d` | cards and controls (usually at 85%, over the page) |
| `overlay` | `#1a1726` | menus, popovers, the Command Center, the permission bar |
| `sunken` | `#07060c` | the webpage well |

Lines and fills are translucent white, so they read the same on any surface:
`line-soft` 6% (separators), `line` 9% (control rings), `line-strong` 16% (hover, emphasis),
`fill` 4% (a row or tile at rest), `fill-strong` 8% (the same, hovered).

Text: `text` `#f4f3fa`, `text-dim` `#b3b0c4`, `text-faint` `#7b7890`.

## Accent

Violet, `accent` `#8b5cf6` with `accent-soft` `#a78bfa` and `accent-deep` `#6d28d9`. As a fill
(`bg-accent-gradient`, with `shadow-glow`) it marks the one primary thing on screen: the active
sidebar destination, the Start page's Go button, a primary button. As a line it marks the active
tab, the current entry in a history list, and keyboard focus. Never decoration.

Semantic colours are separate and rarer: `ok` green for security facts and success, `warn` amber
for planned features, `danger` red for destructive actions, refusals and invariant failures.

## Type

One scale, and every size in the interface is on it:

| Token | Size | Used for |
| --- | --- | --- |
| `micro` | 10 | the inspector's dense log, keyboard hints |
| `tiny` | 11 | secondary lines in dense lists, section labels |
| `small` | 12 | secondary text, captions, badges |
| `base` | 13 | body text, rows, controls |
| `md` | 14 | sidebar destinations, emphasised rows |
| `lg` | 15 | card titles, the Start page search |
| `xl` | 19 | the wordmark in the sidebar |
| `2xl` | 24 | page titles |
| `display` | 30 | statistics |
| `hero` | 46 | the Start page wordmark |

The engine inspector stays at `micro`/`tiny` on purpose: it is a dense instrument panel beside the
page, not content. Numerals are tabular wherever they are compared.

## Radii, depth, motion

Radii: `control` 8 (buttons, inputs), `row` 12 (list rows, sidebar items, tiles), `panel` 16
(cards, dialogs), `page` 20. Shadows: `panel`, `overlay` (dialogs, menus) and `glow` (the accent
fill).

Motion has one curve (`--ease-orbis`, `cubic-bezier(0.2, 0, 0, 1)`), and every animation marks
something arriving, so the eye knows where to look:

| Class | What | Duration |
| --- | --- | --- |
| `orbis-page-in` | an ORBIS page opening (fade, 6 px rise) | 200 ms |
| `orbis-pop-in` | the Command Center and inline confirmations | 160 ms |
| `orbis-fade-in` | the dimmed backdrop behind a dialog | 140 ms |
| `orbis-slide-in` | the permission bar arriving under the toolbar | 180 ms |
| `orbis-loading-sliver` | the address bar while a page loads (the one loop) | 1.1 s |

Colour changes on hover and focus use the same curve at 120 ms. `prefers-reduced-motion` turns
every animation and transition off.

## States

Every control comes from the primitives below, so its states are defined once: hover lifts the
fill (`fill` → `fill-strong`), pressed drops it back, keyboard focus draws a 2 px accent ring
(`:focus-visible`, never on mouse click), disabled is 40% opacity with a tooltip saying why.

## Window sizes

The minimum window is 900 × 600. Below 1180 px wide, the page needs the room: the sidebar shrinks to
icons and the engine inspector steps aside. Both can still be opened while the window stays narrow,
and the saved preferences apply again once it is wide. Pages use a fluid side margin
(`clamp(20px, 4vw, 40px)`), and card grids stack on narrow widths.

On Windows and Linux the app menu bar is hidden (Alt shows it), as browsers do there; macOS keeps
its menu in the system menu bar.

Dark only. Light mode is planned after 1.0 (`PRODUCT.md`); the translucent lines and fills were
chosen so a light ramp can be added by changing tokens, not components.

## Primitives

`src/renderer/components/ui/index.tsx` holds `Button`, `IconButton`, `Confirm`, `Panel`, `EmptyState`,
`Badge`, `PlannedNotice`, `Stat` and `Meter`, and `PageShell` frames every ORBIS page (title,
subtitle, toolbar, width, entrance). Components compose these rather than styling buttons inline, so
hover, focus, disabled and tooltip behaviour is defined once. A new feature that needs a control
adds a variant here rather than a new set of classes.

**`Confirm`** is the only way ORBIS asks before destroying something (clearing history or data,
deleting a bookmark): the question in place of the button that asked, the destructive action in red
naming what it does, and Cancel. Cancel has focus, so Enter never deletes by accident; Esc cancels.
It is inline rather than a window-blocking dialog.

**Menus** are native (right-click on a page or a tab), so they look like the operating system's
own and reach over the webpage. `src/main/browser/context-menu.ts` decides their items.

Two of these exist specifically to keep the interface honest:

- **`EmptyState`** — every list uses it rather than rendering nothing, because a blank region reads
  as a bug. The copy says what would appear and how to make it appear.
- **`PlannedNotice`** — the marker for a destination with no engine support. It says what is missing
  and what it is waiting on, instead of showing a control that silently does nothing.

## Layout

```
┌────────────┬──────────────────────────────────────────┬──────────────┐
│            │  tab strip                               │              │
│  sidebar   ├──────────────────────────────────────────┤  engine      │
│            │  toolbar: back fwd reload [address] +    │  inspector   │
│  worksp.   ├──────────────────────────────────────────┤              │
│  ───────   │                                          │  this tab's  │
│  Start     │                                          │  path        │
│  History   │        webpage, or an ORBIS page         │              │
│  Visual    │        (native view, composited)         │  ──────────  │
│  Tab map   │                                          │  verdict     │
│  Insights  │                                          │              │
│  Settings  │                                          │              │
│  ───────   │                                          │  (or the     │
│  Tools     │                                          │  Research    │
│            │                                          │  assistant)  │
└────────────┴──────────────────────────────────────────┴──────────────┘
```

Both rails collapse. The webpage keeps the centre and the most space.

The right rail holds one panel at a time: the engine inspector, or the Research Assistant. Phase 4's
other features add no new chrome. Tab groups live in the tab strip as a coloured label before their
tabs. Split View divides the page area under slim pane headers. Focus Mode swaps the tab strip for
a one-line bar. The Time Machine is a page like History. The sidebar's Tools section switches Split
View, Focus Mode and the assistant on and off.

## Tabs

ORBIS tabs are flat-topped panels that merge into the toolbar, rather than the rounded trapezoids
other browsers use. The active tab is the same surface as the chrome it belongs to, marked by a
2 px accent hairline along its top edge — the only thing distinguishing it, which keeps the strip
quiet. The strip scrolls horizontally rather than shrinking tabs to illegibility.

## The address bar

The most carefully built control, with four distinct states:

| State | Appearance |
| --- | --- |
| Rest | `line` ring, lock or shield icon reflecting the real scheme |
| Focus | accent ring, contents selected, Cmd/Ctrl+L jumps here |
| Loading | a 2 px accent sliver travelling along the bottom edge |
| Error | `danger` ring, reason printed below in plain language |

Refusals are inline and transient, never modal. A dialog would block the window, and an alert box is
interruption rather than error handling.

## Honesty rules the design enforces

These are design decisions, not just engineering ones:

1. **No control does nothing.** A destination without engine support appears in the rail greyed,
   labelled *Planned*, not clickable.
2. **No fabricated data.** Every figure, node and edge is derived from recorded engine state by the
   pure functions in `src/renderer/lib/derive.ts`, which are unit-tested for exactly this — including
   a test asserting that a discarded forward branch cannot appear in the Visual History Map.
3. **Absent beats estimated.** Insights shows no time-on-site, because the engine records when a page
   was visited but not when it was left. The page says so rather than leaving a gap.
4. **The two maps stay separate.** Visual History Map draws navigations between pages; Tab
   Relationship Map draws which tab opened which. Same rendering ideas, different data, different
   meaning — merging them would destroy both.

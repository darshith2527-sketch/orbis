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

## Surface ramp

Depth comes from a layered ramp and hairlines, never from gradients or glows. Nothing uses a lighter
surface than the thing it sits on.

| Token | Hex | Used for |
| --- | --- | --- |
| `bg` | `#08080b` | the window behind everything |
| `surface` | `#0e0e13` | chrome: sidebar, toolbar, panels |
| `raised` | `#15151c` | controls on the chrome: inputs, buttons |
| `overlay` | `#1b1b24` | popovers above everything |
| `sunken` | `#050507` | the webpage well |

Hairlines: `line-soft` `#1a1a24` for internal separators, `line` `#22222e` for control borders,
`line-strong` `#32323f` for hover and emphasis.

## Accent

One hue — soft violet `#7c6cff` — in three weights, used sparingly enough that its appearance means
something. It marks exactly four things: the active tab's hairline, the active sidebar destination,
the current entry in a history list, and focus rings. It is never used for decoration.

Semantic colours are separate and rarer: `ok` green for security facts, `warn` amber for planned
features, `danger` red for refusals and invariant failures.

## Type

A five-step scale at 10/11/12/13/15/19/28 px. The body size is 13 px and the interface leans on 11
and 12 for chrome, because dense chrome at a readable weight looks more professional than large
text in small boxes. Numerals are tabular wherever they are compared.

## Radii, depth, motion

Radii carry meaning: 6 px for controls, 10 px for panels, 14 px for page containers. Two shadows
only — a soft panel shadow and a stronger overlay shadow. One transition curve across the whole app
(120 ms, `cubic-bezier(0.2, 0, 0, 1)`) applied to colour changes only. One keyframe animation exists
in the entire product: the indeterminate loading sliver in the address bar. `prefers-reduced-motion`
disables all of it.

## Primitives

`src/renderer/components/ui/index.tsx` holds `Button`, `IconButton`, `Panel`, `EmptyState`, `Badge`,
`PlannedNotice`, `Stat` and `Meter`. Components compose these rather than styling buttons inline, so
hover, focus, disabled and tooltip behaviour is defined once. A new feature that needs a control
adds a variant here rather than a new set of classes.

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
│  Tab map   │                                          │  action log  │
│  Insights  │                                          │  + verdict   │
│  Settings  │                                          │              │
│  ───────   │                                          │              │
│  Planned   │                                          │              │
└────────────┴──────────────────────────────────────────┴──────────────┘
```

Both rails collapse. The webpage keeps the centre and the most space.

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

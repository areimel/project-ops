# Project card sizes and table layout: design

Date: 2026-12-07. Status: approved by the owner.

## Context

The Projects grid has a single card size (`renderer/apps/projects/ProjectCard.tsx`, 296 px minimum column), and it's dense and hard to scan. The owner wants:
- today's card kept, renamed **small**;
- a new **medium** card that becomes the default;
- a new **large** card;
- a **condensed table** layout;
- pinned projects always shown as **large** cards, on both the Projects grid and the dashboard, to emphasise them.

The work should reduce duplication: one card component, shared parts, and files under about 300 lines.

Decisions the owner made (via AskUserQuestion):
- **Card content:**
  - medium has the same facts as small, but roomier: bigger type, the full description, every tag;
  - large adds information: site details, a commit-activity strip and the open-task count.
- **Pinned = large** applies on the Projects grid *and* the dashboard.
- **In table layout, pinned projects stay large cards** above the table.
- **The table** has dense rows, and clicking a header sets the existing sort.
- **Approach A:** one `ProjectCard` with a `size` prop and a pure, tested `cardSections()` model. The sizes differ through CSS classes.

## Design (the frontend-design pass: inside the existing Kojima system, no new palette or fonts)

The app already has a strong identity: Black Ops One names, mono labels, hazard bands and barcodes. So the boldness goes into one place, the **large card's file-plate**. Small and medium stay quiet.

```
SMALL (today)          MEDIUM (default)              LARGE (pinned; 2-col span on wide grids)
┌────────────────┐     ┌──────────────────────┐      ┌──────────────────────────────────────────────┐
│CAT        ●Act │     │CAT              ●Act │      │▚▚▚ CAT ────────────────── ●Active  ║│║││║ id│ ← hazard edge + Barcode
│Name            │     │Name (fs-2xl)         │      ├───────────────────────┬──────────────────────┤
│desc (3 lines)  │     │desc (6 lines)        │      │Name (fs-3xl)          │ Client     Acme Co   │
│[tag][tag] +2   │     │[tag][tag][tag][tag]  │      │full description       │ Hosting    Netlify   │
│Branch  main •  │     │Branch      main •    │      │[tag][tag][tag]        │ Launch     12 Jan 27 │
│Commit  2d ago  │     │Last commit 2 days    │      │                       │ Activity ▁▃▅▂▇▁▃ 12w │ ← BarStrip
│Folder ~/…/x    │     │Stack  Folder  Links  │      │                       │ Open tasks  3        │
├────────────────┤     ├──────────────────────┤      │Branch · commit · stack · folder · links      │
│[Editor] ⎘ ⧉ 📌✎│     │[Editor] ⎘ ⧉     📌 ✎ │      ├──────────────────────────────────────────────┤
└────────────────┘     └──────────────────────┘      │[Editor] [Terminal] [Folder] ⎘        📌 ✎   │
  --card-min 296         --card-min 360               └──────────────────────────────────────────────┘
                                                        --card-min 520; body is two columns ≥ 720 px, stacked below

TABLE (dense, sticky header; clicking Name or Last commit sets the sort, with aria-sort)
 ● │ Name ▲          │ Category │ Tags        │ Stack      │ Branch  │ Last commit │ [Editor] 📌 ✎
```

- The large card's right column shows only the rows that have data. It reuses `siteRows()` from `dossier/dossierModel.ts`. The activity strip is a 12-week `BarStrip`. The open-task count is a button that opens the dossier.
- The size is set by a class (`projects-card-sm|md|lg`) and per-size tokens: `--card-min`, the name size, the description clamp and `contain-intrinsic-size`. There is no duplicated markup. The large card spans `grid-column: span 2` only when the grid has room (a container query).

## Approaches

- **A. One card with a `size` prop (chosen).** `ProjectCard` takes `size: "sm" | "md" | "lg"`. A pure `cardSections(size)` in `cardModel.ts` decides what each size shows, and CSS classes and tokens make the visual difference. There is one source of markup, and the logic is tested without a DOM.
- **B. Three components sharing parts.** Each size is easy to read on its own, but the header, name and footer markup would repeat three times. Rejected: it works against the goal of reducing duplication.
- **C. A config-driven section renderer.** Flexible, but an abstraction this app does not need. Rejected.

## Reuse (do not rebuild)

- `cardStatus`, `cardCategory`, `cardMuted`, `capList`, `traitRows`, `splitFolder`, `stackLabel` → `renderer/apps/projects/cardModel.ts`
- `GitRows`, `OpenActions`, `ProjectLinks`, `NoneText` → `ProjectParts.tsx`
- `siteRows`, `hasSiteDetails` → `dossier/dossierModel.ts`
- `BarStrip`, `Barcode`, `HazardBand`, `Segmented`, `StatusDot`, `Badge variant="tag"`, `KeyValue` → `renderer/components/common/`
- `SORT_OPTIONS`, `SortKey`, `pinnedSplit`, `relativeTime`, `DAY` → `projectsModel.ts`
- `healViewState`, `VIEW_STATE_KEY` → `filterState.ts`; `loadStored`/`saveStored` → `utils/storedState.ts`
- `projectTasks`, `useTasks` → tasks app / hooks

## Left to the builder

- The exact token values per size (type scale step, padding), tuned from captures.
- The week boundary for the activity strip (local weeks ending today).
- Where the table's narrow-window overflow scrolls (the table's own wrapper).

## As built

The build follows the plan, with these differences (the code wins):

- **No grid span.** The large card does not span two grid columns. It is a single card; its body becomes two columns from 580 px of card width (container query on `.projects-card-lg`). The large grid's `--card-min` is 600 px, so large cards are wide enough for the two-column body.
- **Size tokens.** `--card-min` is 296 px for small, 360 px for medium and 600 px for large (`projectCard.css`). The per-size name size, padding, gap, trait size and `contain-intrinsic-size` are set on the `projects-card-<size>` class.
- **Activity and tasks.** The large card's activity is `commitWeeks` (12 local weeks ending today, zero-filled, from every project's `commitDays`). The open-task count comes from `openTaskCounts` (tasksModel.ts) through `useTasks`, and the button opens the dossier.
- **Open buttons.** On the large card all three labelled buttons show (Editor, Terminal, Folder). The table's actions cell uses `OpenActions` with the editor label and icon buttons, plus pin and edit icons, rather than a separate set of buttons.
- **Pinned split.** `pinnedSplit` now returns the number of pinned projects at the front of the sorted list (the whole length when every project is pinned), instead of the index of the first unpinned one. The Projects screen renders those as large cards in every layout; the rest follow the layout, and a table sits below the pinned cards.
- **Shared grid.** `ProjectGrid.tsx` is the one card grid for both the Projects screen and the dashboard (class `projects-grid-<size>`); the dashboard pins with `size="lg"`.
- **Layout storage.** The layout is `layout` in the stored `projects.view.v1` view (`ViewState.layout`), healed to medium when the stored value is missing or unknown, so older stored views load unchanged.
- **Table.** `ProjectTable.tsx` and `projectTable.css`; rows reuse the card's model and parts (`cardModel`, `ProjectParts`), and the Name and Last commit headers set the existing sort with `aria-sort`.
- **Review fixes.** `.card-grid` columns are `minmax(min(var(--card-min), 100%), 1fr)`, so a large card never overflows a narrow container. The table wrapper has no overflow of its own, so the screen's scroll area scrolls it both ways and the sticky header sticks. Buttons in table cells draw their focus ring inside the cell, since cells clip their text. The open-task button is named "N open tasks: open project page", and the activity strip's name gives the total and the latest week (`activityLabel` in `cardModel.ts`).

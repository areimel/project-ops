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

(Filled in after the build.)

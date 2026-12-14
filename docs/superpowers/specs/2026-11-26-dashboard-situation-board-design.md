# Dashboard situation board: design (2026-11-26)

## Context

The dashboard (`renderer/apps/dashboard/`) is three plain sections (Pinned, Recent and Resources) in one column. It uses none of the dossier's look (hazard band, barcode, stamp, reg marks, mosaic). The owner wants a high-tech micro-graphics, intelligence-agency look (references in `docs/design-examples/`: spec-plate labels, serials, barcodes, hazard stripes, status lines, big numerals). The dashboard should also tell them something, not only launch projects.

Decisions from the owner:
- **Situation overview first.** A status board opens the page; pinned, recent and links come below it.
- **New panels:** status board header, needs-attention list, activity strip, launch schedule with stack and category breakdowns, and **notes and to-dos** the owner writes by hand.
- **Bundle a technical mono font** app-wide through `--font-mono`: IBM Plex Mono from `@fontsource` (my pick: more institutional and engineering-like than JetBrains Mono).
- **Pinned keeps the full `ProjectCard`; Recent becomes a compact ledger.**

Every panel except notes uses data the page already has (`ProjectView`, `useRoots`, `useScanState`). Notes need a new stored collection.

## Design direction

Kojima tokens stay (safety-orange accent, DM Sans body text). The look comes from one bold element, the **status plate** at the top: a hazard band, a row of large mono numerals with labels, a barcode and serial, a "scanning" stamp, an "as of" timestamp. Everything below is a quiet hairline **Mosaic** of panels with mono kickers and dense rows, like a spec sheet. No ambient motion (project rule: motion only in answer to an action); the Rescan button shows a Spinner while it runs.

```
┌ hazard band ─────────────── PROJECT OPS // SITUATION BOARD ──────────────┐
│ 24     18      4       2        3        2          ║│║││║║│  PO-…    │
│ TOTAL  ACTIVE  PAUSED  ARCHIVED UNCOMMIT MISSING    as of 2026-11-26 14:02 │
│ 3 scan folders · last scan 2h ago                [Rescan]  [SCANNING]    │
└──────────────────────────────────────────────────────────────────────────┘
┌ NEEDS ATTENTION (7) ─────────────┬ ACTIVITY · last commit by week ───────┐
│ ● harbor-api  uncommitted changes │ ▁▂▅▇▃▁▂▁▄▆▂▁   (12 weeks)             │
│ ○ vanished    folder missing      │ latest: commit harbor-api 2d          │
│ ◐ quiet-…     no commit in 41 d   │                                       │
├──────────────────────────────────┴──────────────────────────────────────┤
│ PINNED                                    (full ProjectCards, card-grid) │
├ RECENT (ledger) ──────────────────┬ NOTES & TO-DOS ──────────────────────┤
│ ● atlas-site  main  opened 1h [Open]│ [ add a to-do… ] [To-do|Note]       │
├ LAUNCHES ────────┬ STACK ──────────┬ CATEGORY ──────────────────────────┤
│ T-12 atlas-site  │ ████ react 9    │ ███ clients 7                       │
├ RESOURCES (grouped links, as today) ────────────────────────────────────┤
```

Narrow widths: the Mosaic container queries already stack cells (`narrowSpan`).

## DRY: shared pieces

- **Move `DossierGraphics` to common** (the TODO says to do this at a third use, and the dashboard is it): `renderer/components/common/Graphics.tsx` (`HazardBand`, `Barcode`, `RegMarks`, `Stamp`, `DotGrid`), CSS to `renderer/styles/graphics.css` with generic classes (`hazard`, `barcode`, `stamp`, `reg-mark`, `dotgrid`), and `barcodeBars`/`fileSerial` to a pure `components/common/graphicsModel.ts`. Update the dossier and the styleguide `dossier-plate` entry; move the existing tests.
- **New common components** (each with a styleguide entry, or `tests/styleguideCoverage.test.ts` fails; CSS in `renderer/styles/`):
  - `Readout`: a large mono numeral with a label and an optional tone. Used 6× in the status plate, and for the launch countdown.
  - `BarList`: horizontal labelled bars with counts and an optional click handler. Used for stack and category.
  - `BarStrip`: vertical micro-bars for a series. Used for the activity strip.
  - `Ledger` / `LedgerRow`: a dense row with a status light, primary text, mono meta and an end slot. Used by Recent, Needs attention and Launches (three uses), and by notes if it fits. First check whether `List.tsx` can be extended instead of adding a new component.
- Every panel is a `MosaicCell` with `label` and `end` (a count readout). This puts the unused `end` prop to work.
- Reuse what exists: `StatusDot` / `cardModel` status light, `useProjectActions` (show, open, filter), `updateStoredFilters`, `formatDate`, `utils/format` relative times, `useAttempt`, `SectionHead`, `EmptyState`, `Button`, `IconButton`, `TextField`, `Segmented`.

## Pure models (tested)

- `renderer/apps/dashboard/intelModel.ts` (new) + `tests/apps/intelModel.test.ts`:
  - `statusCounts(projects)`: total, active, paused, archived, dirty, missing.
  - `lastScanAt(projects)`.
  - `attentionItems(projects, now)`: dirty; missing; active with no commit in more than `STALE_DAYS = 30` days; one summary row for "N projects have no category" (tags do not count, so it matches the filter it opens), which opens the grid with the uncategorised filter. The rows are sorted by severity.
  - `commitWeeks(projects, now, weeks = 12)`: counts per week of each project's *last* commit (the only commit date stored, so the panel copy says "last commit by week").
  - `latestEvents(projects, n)`.
  - `launchSchedule(projects, now)`: upcoming launches (ascending, with days to go) and launches in the past 90 days.
  - `breakdown(projects, key)`: stack and category counts, top 6 plus "Other".
- `dashboardModel.ts` keeps tiles, links and the link draft. `recentTiles` feeds the ledger unchanged.
- `notesModel.ts`: ordering (open to-dos first, then notes, done items last) and the draft and patch, following the link-draft pattern.

## Notes collection (new stored data)

This follows the resource-links pattern exactly:
- `shared/notes/notes.ts`: `noteSpec` (`name: "dashboard-notes"`, max 200), fields `kind: "todo" | "note"`, `text` (≤ 2000 chars, multi-line allowed for notes) and `done: boolean`; `healNote`, `healNotePatch` and `NoteView`.
- `shared/ipc/notes.ts`: `notes:list`, `notes:create`, `notes:update`, `notes:remove`, `notes:clear-done`, push `notes:changed`. These carry no path or URL, so they fit the IPC rules. Merge into `shared/ipc/index.ts`.
- `electron/store/notes.ts`, `electron/features/notes.ts`, `electron/ipc/notes.ts` (validators `v.recordId`, `v.raw` for the patch), registered in `electron/ipc/index.ts`.
- Add the collection to `COLLECTION_NAMES` in `electron/store/bundle.ts` and to the map in `dataTransfer.ts`. Export, import and reset then cover it. Bundle version 1 stays, because an old file without the collection simply leaves notes alone.
- `renderer/hooks/useNotes.ts`: a `pushStore`, like `useResourceLinks`.
- Tests: heal and patch in `tests/notes/`, and the bundle names test.
- The UI is `NotesPanel.tsx`: an inline add field, a To-do/Note `Segmented`, a checkbox for to-dos, editing in place, Remove and Clear done. If no checkbox control exists, add a `Checkbox` common component with a styleguide entry. The copy warns that notes are stored unencrypted (same rule as site notes).

## File layout after the change (each file under ~300 lines)

`renderer/apps/dashboard/`: `DashboardApp.tsx` (data and wiring only), `StatusPlate.tsx`, `AttentionPanel.tsx`, `ActivityPanel.tsx`, `RecentLedger.tsx`, `LaunchesPanel.tsx`, `BreakdownPanel.tsx` (one component for both stack and category), `NotesPanel.tsx`, `ResourceLinks.tsx`, `LinkDialog.tsx`, `dashboard.css` (split into `statusPlate.css` if it grows), `dashboardModel.ts`, `intelModel.ts` and `notesModel.ts`.

## Approaches considered

- **Situation overview first** (picked): a status plate opens the page, then attention and activity, then pinned, recent, notes, launches, breakdowns and links. It answers "what needs me?" before "what do I open?".
- Launchpad first: pinned and recent stay on top with the intel panels below. Rejected by the owner.
- Split command view: a launchpad column plus a narrow intel rail. Rejected because the rail is too narrow for the bar charts and ledgers.

## Feature ideas for later (not in this build)

Per-card refresh button (`projects:refresh` exists); bulk categorise from the "unsorted" attention row; linking a to-do to a project (`projectId` on a note, shown on the dossier); a full commit history per project (would need git log in main).

## As built

Where the build differs from the plan above:

- `Ledger` is its own component, not an extension of `List`, so the 44 px listbox rows stay as they are for the other screens.
- Notes are not a `Ledger`: `NoteRow` in `NotesPanel.tsx` is its own small list, because note text wraps over several lines.
- Undo on a note remove creates the note again with the same kind, text and done state (a new id and new timestamps). There is no restore channel.
- The status line strip (an inverted strip on the plate, from `statusLine()`) was added after the first captures.
- The tone for uncommitted changes is accent. There is no warning tone.
- The unsorted row opens the grid with `UNSORTED_FILTER`, which sets the uncategorised category and clears the other filters.
- The CSS split went further than planned: `panels.css` and `notes.css` sit beside `statusPlate.css` and `dashboard.css`.
- Full width with a left sidebar (a follow-up the owner asked for the same day). The 1280 px cap is gone. A common `SplitPane` holds a sidebar, "Field log", with Needs attention, Recent, Launches and Resources, and the main body with the plate, Activity and Notes, Pinned, Stack and Category. Each scrolls on its own. The sidebar folds to a 44 px rail (`DashboardSidebar.tsx`) that shows the attention count. The fold is stored in `localStorage` (`sidebarState.ts`), and a window under 1000 px starts folded until the owner picks. Resources became a `MosaicCell`. A narrow `Ledger` wraps its actions onto their own line. The plate's six readouts go 6, 3 by 2, or 2 by 3, so the grid never ends with a hole.

Activity (2026-11-28): the 12-week strip of last commits became a GitHub-style calendar of commits per day over a year (`CommitCalendar.tsx`, `react-activity-calendar`). The scan now reads `git log --since` per repository and stores the counts per local day in `scan.commitDays`; `commitCalendar` in `intelModel.ts` sums them.

## As built (2026-12-09)

The "Field log" sidebar and its `DashboardSidebar.tsx`, `sidebar.css` and fold state are gone. The screen list is now the shell's global sidebar (`renderer/shell/Sidebar.tsx`, fold `shell.sidebar.v1`), and the dashboard body is one column: the situation board, Needs attention beside Launches, Pinned, Recent beside the Resources teaser, then Stack beside Category. See `docs/superpowers/specs/2026-12-09-global-sidebar-design.md`.

# Situation board design (2026-12-08)

## Context

The dashboard's **Situation board** (`renderer/apps/dashboard/StatusPlate.tsx`) is one 76-line block (header, status line, readouts, scan footer). Below it sits a separate row: **Activity** (`ActivityPanel.tsx`) beside **Notes and to-dos** (`NotesPanel.tsx` + `NoteRow.tsx`). The owner wants:

- the board to be a thin **parent** made of small child components;
- **Activity moved inside** the board;
- a new **task feed** (from the Tasks board) that **replaces Notes and to-dos**;
- the **notes feature removed entirely** (front end, IPC, store, table, export key), with fewer components and lines overall and consistent styling.

Decisions made with the owner:
- Notes: removed entirely; migration 002 **drops the `notes` table** (existing notes are lost; export first). Old export files' `dashboard-notes` key and a legacy `dashboard-notes.json` are ignored.
- Feed content: **urgent first**, open tasks only, capped.
- Feed actions: open/edit a task (dialog on the dashboard), add a task, **quick mark done** (checkbox), open the board.
- Layout: header, status line, readouts, then **Activity (7/12) beside the task feed (5/12)** inside the plate (stacked when narrow), scan footer last.
- Structure: a new `renderer/apps/dashboard/plate/` folder; `StatusPlate.tsx` goes away.

Approaches considered: (A) plate folder with a thin `SituationBoard` composing small parts (chosen: each file small, one place for the board); (B) keep `StatusPlate` and add a wrapper (fewer files but leaves the 76-line block and two styling homes).

## Design

### `renderer/apps/dashboard/plate/`
- `SituationBoard.tsx` — thin parent, props are what `StatusPlate` took plus `calendar`, `events`, `onShow`. Renders `<section class="dashboard-plate">`, `RegMarks`, `HazardBand`, then the children in order. No logic.
- `PlateHeader.tsx` — name, "As of", serial, barcode (moves `stamp()` and `countsHex` here; `stamp` stays exported).
- `PlateStatusLine.tsx` — the inverted status strip.
- `PlateReadouts.tsx` — the eight `Readout`s (unchanged).
- `PlateFooter.tsx` — scan folders / last scan, spinner + stamp, Rescan.
- `ActivityPanel.tsx` + `CommitCalendar.tsx` — moved here from `dashboard/` unchanged except imports (still a `MosaicCell`).
- `TaskFeed.tsx` — new, a `MosaicCell` labelled "Tasks", end = `PanelCount` "N open". Placed with Activity in a common `Mosaic` inside the plate body.
- `plate.css` — `statusPlate.css` moved/renamed; plus `.dashboard-plate-mosaic` spacing only.

`DashboardApp.tsx` replaces the `StatusPlate` + Activity/Notes `Mosaic` with one `<SituationBoard …/>`; the no-projects branch shows `<Mosaic><TaskFeed narrowSpan={12} /></Mosaic>` where Notes was.

### Task feed
- Pure: `feedTasks(tasks, todayKey, cap)` in `renderer/apps/tasks/tasksModel.ts` → `{ shown, more }`. Open tasks only (not done); rank: overdue (oldest due first) → due today → due within 7 days (by date) → in progress → to do → backlog; ties keep board order. Cap `FEED_CAP = 8`. Reuse `isOverdue`, `dueLabel`'s day maths (`localDayKey`).
- Component reuses `useTasks`, `useProjects`, `useTaskEditor` (dialog + add), `TaskCard compact` with `projectLabel` (feed shows the project name, so pass the label rather than null), and the common `Checkbox` as a lead per row ("Mark <title> done").
- Mark done: `api.place(id, "done", null)`; toast "Marked done" with Undo → `api.place(id, oldStatus, oldBeforeId)` where `oldBeforeId` is the next id in that column (`columnIds` in `shared/tasks/order.ts`). Pure helper `undoTarget(tasks, id)` in `tasksModel.ts`.
- Footer `btn-row`: "Add task" (`editor.create({ status: "todo" })`), "Open board" (clear stored task filters as `onTasks` does, then navigate). "+N more open" hint when capped. Empty: `PanelHint` "No open tasks. Add one here or on the Tasks board."
- `TaskCard` gets one optional `lead?: ReactNode` slot (rendered before the title) rather than a new row component. DRY: `ProjectTasksCell` and `TaskFeed` share the "Open board" navigation via a small `openTasksBoard(navigate, filters)` helper in `tasksViewStore.ts` (third use with `DashboardApp.onTasks`).

### Notes removal (whole feature)
Delete: `shared/notes/`, `shared/ipc/notes.ts`, `electron/ipc/notes.ts`, `electron/features/notes.ts`, `electron/store/notes.ts`, `electron/store/mappers/notes.ts`, `renderer/hooks/useNotes.ts`, `dashboard/NotesPanel.tsx`, `NoteRow.tsx`, `notesModel.ts`, `notes.css`, `tests/notes/`, `tests/apps/notesModel.test.ts`.
Edit: `shared/ipc/index.ts` (drop part), `electron/ipc/index.ts`, `electron/main.ts` (`initNotes`), `electron/store/mappers/index.ts` (TABLE_DEFS, PARENT_FIRST), `legacyImport.ts` (SPECS), `dataTransfer.ts`, `bundle.ts` (`COLLECTION_NAMES`; an unknown `dashboard-notes` key is already dropped by `healBundle`, add a test), `DataSection.tsx` copy.
New: `electron/store/migrations/002_drop_notes.ts` (`DROP TABLE IF EXISTS notes;`) + entry in `migrations/index.ts`. Tests: `tests/store/db.test.ts` (migrates to 2, no notes table), `bundle.test.ts`, `mappers.test.ts`, `legacyImport.test.ts`, `tests/store/fixtures.ts` (keep its own `notes` fixture spec if only used generically — it is a test fixture, not the feature).
Seed/e2e: `scripts/lib/seed.mjs` stops writing `dashboard-notes.json`; `e2e/transfer.spec.ts`, `screens.spec.ts`, `persistence.spec.ts`, `migration.spec.ts` drop notes expectations.

### Docs
`CLAUDE.md` (dashboard, notes, IPC parts, tables, seed description, layout lines), `CHANGELOG.md` new entry, "As built" note in `docs/superpowers/specs/2026-11-19-dashboard-home-design.md`, guides that mention notes (`add-a-stored-collection.md`, `add-an-ipc-channel.md`) if they use notes as the example. New design doc `docs/superpowers/specs/2026-12-08-situation-board-design.md` (this design).

## Verification
- `pnpm typecheck && pnpm test`.
- Build and capture: `pnpm exec vite build --configLoader runner && pnpm build:electron`, then `node scripts/capture.mjs --out /tmp/claude-1000/s/853942605816/scratchpad/dash.png --delay 4000` (dashboard, dark) and `--seed-light`; check the plate holds Activity + Tasks feed, seed tasks `…02` (overdue) first.
- Mark done via eval: `--eval 'document.querySelector(".dashboard-feed input[type=checkbox]").click()'` and check the task leaves the feed.
- `--empty` capture: empty state shows the task feed, no notes.
- `pnpm test:e2e` (Xephyr) after seed/e2e updates.
- File sizes: every new/changed file under ~300 lines; net line count reported.

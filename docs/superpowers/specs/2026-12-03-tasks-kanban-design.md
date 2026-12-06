# Tasks: a kanban board for project tasks

## Context

Project Ops shows projects but has nowhere to plan the work on them. This adds a third screen, **Tasks**: a kanban board where each task is a card dragged between four fixed columns (Backlog, To do, In progress, Done), optionally tied to a project. The same tasks show on each project's dossier page and as counts on the dashboard.

The main job of this file is to **freeze the contracts** (file names, exported names, signatures, one-line semantics) so several people can build disjoint files in parallel without talking to each other. A signature here is binding; a body is not. If a signature turns out wrong, change this file in the same commit that changes the code.

Decided with the owner (not reopened here):

- **Library:** classic `@dnd-kit/core` + `@dnd-kit/sortable` + `@dnd-kit/utilities`. Board logic follows the Dice UI / Kibo UI kanban pattern, rendered with our common components and token CSS. No Tailwind, no Radix.
- **Scope:** one global board with a project filter, a Tasks cell on the dossier, task counts on the dashboard.
- **Columns:** Backlog, To do, In progress, Done. Fixed.
- **Task fields:** title, notes, priority (low, normal, high), due date, tags, project.

### Goals

- A new main-only collection `tasks.json`, mirroring the dashboard notes feature end to end (shared heal, healed patch, main handlers, push store).
- Drag a card within and between columns, by pointer and by keyboard, with screen-reader announcements; a drop never snaps back (optimistic update).
- Order is the owner's: it is the array order in `tasks.json`, so it survives restarts, export and import.
- Undo after removing a task, keeping its id and position.
- A dossier cell with that project's open tasks; dashboard readouts (open tasks, overdue) and one "overdue tasks" attention row.

### Non-goals

- Custom columns, swimlanes, WIP limits, subtasks, assignees, recurring tasks, reminders or notifications.
- Cascading deletes: removing or hiding a project leaves its tasks alone; they show "Project removed".
- A view of removed tasks, or Undo for "Clear done".
- Rich text notes (plain text, as for site notes and dashboard notes).

### Approaches considered

- **`@dnd-kit` classic (chosen):** headless, keyboard sensor and live-region announcements built in, works with React 19, the base of the shadcn-style kanbans, so the multiple-containers pattern is well trodden.
- **Atlassian `pragmatic-drag-and-drop`:** native HTML5 drag; no keyboard dragging out of the box (Atlassian adds it with separate menus), more of our own glue.
- **The `@dnd-kit` rewrite (`@dnd-kit/react`):** still pre-1.0 with a moving API; not worth the churn for one board.
- **`@hello-pangea/dnd`:** good keyboard support but opinionated DOM and styling, list-only layouts and a heavier bundle; we want headless.

## Data

### `shared/tasks/tasks.ts` (template: `shared/notes/notes.ts`)

```ts
import type { CollectionSpec, RecordBase } from "../collections/base";
import { isRecordId } from "../collections/base";
import { isObject, isoDate, line, oneOf, strList, text } from "../collections/heal";
import { PROJECT_LIMITS } from "../projects/record";

export const TASK_LIMITS = {
  max: 1000, title: 200, notes: 4000,
  tags: PROJECT_LIMITS.tags, tag: PROJECT_LIMITS.tag,        // 20 tags, 32 characters each
} as const;

export const TASK_STATUSES = ["backlog", "todo", "doing", "done"] as const;   // also the column order
export type TaskStatus = (typeof TASK_STATUSES)[number];
export const TASK_PRIORITIES = ["low", "normal", "high"] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];

/** Display labels live here so main, the board and the announcements say the same words. */
export const STATUS_LABELS: Record<TaskStatus, string> = { backlog: "Backlog", todo: "To do", doing: "In progress", done: "Done" };
export const PRIORITY_LABELS: Record<TaskPriority, string> = { low: "Low", normal: "Normal", high: "High" };

export interface TaskFields {
  title: string;              // line(), never empty, at most 200
  notes: string;              // text(), line breaks kept, at most 4000, "" = none
  status: TaskStatus;         // unknown -> "todo"
  priority: TaskPriority;     // unknown -> "normal"
  due: string | null;         // isoDate() YYYY-MM-DD (a local calendar day), else null
  tags: string[];             // strList(tags, 20, 32)
  projectId: string | null;   // isRecordId() shape check only; never checked against projects.json
}

export type TaskRecord = RecordBase & TaskFields;
export interface TaskView extends TaskFields { id: string; createdAt: number; updatedAt: number }

/** What the page may send for a new task or an edit: only the keys it wants to set. */
export type TaskPatch = Partial<TaskFields>;

/** A stored record's fields; null when the title is empty. Every other field heals to a default. */
export function healTask(raw: unknown): TaskFields | null;

/**
 * Keeps only the six user keys with valid values; an invalid value drops that key, never defaults it.
 * title: kept when non-empty after line(). notes: any string, through text() ("" clears).
 * status, priority: kept when one of the values. due: null or "" -> null; a real date -> it; else dropped.
 * tags: an array -> strList(). projectId: null or "" -> null; a record id -> it; else dropped.
 */
export function healTaskPatch(raw: unknown): TaskPatch;

export const TASK_MESSAGES = {
  title: "Give the task a title.",
  due: "Use a full date.",
  full: `You can keep at most ${TASK_LIMITS.max} tasks.`,
  gone: "That task can no longer be brought back.",
} as const;

/**
 * Why a raw patch cannot be saved, in the owner's words, or null. A `title` that was sent but did not survive
 * healing is TASK_MESSAGES.title, and so is a missing title with `requireAll` (a new task). A `due` that was sent,
 * is not null or "", and did not survive healing is TASK_MESSAGES.due. Title is checked first.
 */
export function taskPatchProblem(raw: unknown, requireAll: boolean): string | null;

/** Only main opens it (openCollection(taskSpec)). */
export const taskSpec: CollectionSpec<TaskFields> = { name: "tasks", version: 1, max: TASK_LIMITS.max, heal: healTask };

/** Copies every field (tags as a new array). */
export function toTaskView(record: TaskRecord): TaskView;
```

### `shared/tasks/order.ts`

Order is the array order of the collection. A column's order is the flat array filtered by status. One pure function places a task; main uses it for `tasks:move`, the page for the optimistic drop.

```ts
import type { TaskStatus } from "./tasks";

/**
 * A new array with task `id` set to `status` and placed before `beforeId` in that column. Generic, so it works on
 * records (main) and views (page); the moved item is `{ ...item, status }`, every other item is the same object.
 * - unknown `id`: returns `items.slice()` unchanged.
 * - `beforeId === id`: the status is set and the item keeps its index in the flat array.
 * - `beforeId` a task of `status` (and not `id`): the item is removed, then inserted at the anchor's index.
 * - `beforeId` null, unknown, or a task of another status: end of the target column, that is right after the last
 *   other item with `status`; when the column is otherwise empty, at the end of the flat array.
 * Never touches timestamps.
 */
export function placeTask<T extends { id: string; status: TaskStatus }>(
  items: readonly T[], id: string, status: TaskStatus, beforeId: string | null,
): T[];

/** The ids of one column in order. */
export function columnIds<T extends { id: string; status: TaskStatus }>(items: readonly T[], status: TaskStatus): string[];
```

### `shared/ipc/tasks.ts`

Registered in `IPC_PARTS` and the `IPC` spread in `shared/ipc/index.ts` (`tests/ipc.test.ts` compares the two). No channel takes a path, URL or command; text arrives only inside a patch that main heals.

```ts
export const tasksIpc = {
  "tasks:list": invoke<[], TaskView[]>(),                                                    // flat, stored order
  "tasks:create": invoke<[patch: TaskPatch], TaskView>(),                                    // needs a title; end of its column
  "tasks:update": invoke<[id: string, patch: TaskPatch], TaskView>(),                       // a status change goes to the end of the new column
  "tasks:move": invoke<[id: string, status: TaskStatus, beforeId: string | null], TaskView>(),
  "tasks:remove": invoke<[id: string], void>(),
  "tasks:restore": invoke<[id: string], TaskView>(),                                         // only the last removed task
  "tasks:clear-done": invoke<[], number>(),                                                  // how many were removed
  "tasks:changed": event<TaskView[]>(),                                                      // after every write
} as const;
```

Validators (`electron/ipc/tasks.ts`): `v.none` for list and clear-done; `v.args(patch)` and `v.args(v.recordId, patch)` with `const patch = v.raw as Check<TaskPatch>`; `v.args(v.recordId, v.oneOf(TASK_STATUSES), v.nullable(v.recordId))` for move; `v.args(v.recordId)` for remove and restore.

## Main

`electron/store/tasks.ts`: `export const tasksStore = (): Collection<TaskFields> => openCollection(taskSpec);` (as `store/notes.ts`).

### `electron/features/tasksCore.ts` (pure, tested in `tests/main/tasksCore.test.ts`)

`replaceAll` heals every item and keeps each item's `id`, `createdAt` and `updatedAt` as given (`collectionCore.ts`, `toRecord`), so these functions set `updatedAt` themselves.

```ts
/**
 * placeTask on records. `updatedAt` becomes `now` only when the status changes; a reorder in the same column is
 * not an edit and keeps it. Returns null when nothing would change (same status, same flat index), so the caller
 * skips the write. Throws Error("Not found") for an unknown id.
 */
export function moveTask(items: readonly TaskRecord[], id: string, status: TaskStatus, beforeId: string | null, now: number): TaskRecord[] | null;

/**
 * An edit as one new array: `{ ...current, ...patch }` healed with healTask (throws Error("Not found") for an unknown
 * id, Error("Invalid tasks record") if the result does not heal), `updatedAt = now` always (as the collection's
 * update does). When the patch changes the status, the task moves to the end of the new column (placeTask with null);
 * otherwise it keeps its index.
 */
export function editTask(items: readonly TaskRecord[], id: string, patch: TaskPatch, now: number): TaskRecord[];

/** Every task that is not done, order kept. */
export function withoutDone(items: readonly TaskRecord[]): TaskRecord[];
```

### `electron/features/tasks.ts` (what the handlers call; template `features/notes.ts`)

```ts
export const listViews = (): TaskView[];
/** Subscribes `tasks:changed` to the store, once. Called from main.ts next to initNotes(). */
export function initTasks(): void;
/** Full list -> TASK_MESSAGES.full; then taskPatchProblem(raw, true); then store.create(healTaskPatch(raw)). */
export function create(raw: unknown): TaskView;
/** taskPatchProblem(raw, false); then replaceAll(editTask(list, id, healTaskPatch(raw), Date.now())): one write, one push. */
export function update(id: string, raw: unknown): TaskView;
/** moveTask; a null result writes nothing and returns the current view; else one replaceAll. */
export function move(id: string, status: TaskStatus, beforeId: string | null): TaskView;
/** store.remove(id) and keep its { record, index } as the one "last removed" task (replacing any earlier one). */
export function remove(id: string): void;
/**
 * Only when `id` is the last removed task: store.restore(record, index) (keeps id and position; the collection
 * clamps the index), then forgets it. Any other id, or nothing held: throws TASK_MESSAGES.gone. A full list
 * throws TASK_MESSAGES.full first.
 */
export function restore(id: string): TaskView;
/** One replaceAll(withoutDone(list)) when anything is done; returns how many went. Forgets the last removed task. */
export function clearDone(): number;
/** Drops the held "last removed" task. Called by importData and resetData in store/dataTransfer.ts, next to invalidateScan(). */
export function forgetRemovedTask(): void;
```

The "last removed" record lives only in memory (a module variable), so a restart also forgets it. Restore never takes a record from the page.

Other main wiring: `register()` in `electron/ipc/tasks.ts`, added to `electron/ipc/index.ts`; `initTasks()` in `electron/main.ts`; `taskSpec.name` in `COLLECTION_NAMES` (`electron/store/bundle.ts`) and `[taskSpec.name]: tasksStore()` in `targets()` (`electron/store/dataTransfer.ts`); the reset wording in `renderer/settings/DataSection.tsx` gains dashboard notes and tasks (it is stale today). An import file without `tasks` leaves tasks alone (as with notes). `tests/store/bundle.test.ts` gets a tasks round trip.

## Renderer: shared pieces

### `renderer/hooks/useTasks.ts`

A `createPushStore<TaskView[]>` like `useNotes.ts` (`tasks:list`, `tasks:changed`, initial `[]`).

```ts
export function useTasks(): {
  tasks: TaskView[]; status: "loading" | "ready" | "error"; error: string | null;
  reload(): Promise<void>;
  create(patch: TaskPatch): Promise<TaskView>;
  update(id: string, patch: TaskPatch): Promise<TaskView>;
  remove(id: string): Promise<void>;
  restore(id: string): Promise<TaskView>;
  clearDone(): Promise<number>;
  /**
   * Optimistic move: store.set(placeTask(current, id, status, beforeId)) at once, then tasks:move. On failure it
   * calls store.reload() and rethrows, so useAttempt shows the error and the board shows main's truth.
   * The following tasks:changed push replaces the local guess.
   */
  place(id: string, status: TaskStatus, beforeId: string | null): Promise<void>;
};
```

### `renderer/utils/storedState.ts`

The try/catch load, heal and save pair, now used three times (rule of three).

```ts
/** JSON.parse of localStorage[key] through `heal`; a missing key heals null; any exception (storage off, bad JSON) heals null. */
export function loadStored<T>(key: string, heal: (raw: unknown) => T): T;
/** JSON.stringify into localStorage[key]; a failure (storage off or full) is ignored. */
export function saveStored(key: string, value: unknown): void;
/** load, change, save: for a screen that sets another screen's stored state before navigating there. */
export function updateStored<T>(key: string, heal: (raw: unknown) => T, change: (value: T) => T): void;
```

No behaviour change for the two existing users; their exported names stay:

- `projects/viewStore.ts`: `loadViewState = () => loadStored(VIEW_STATE_KEY, healViewState)`, `saveViewState = (s) => saveStored(VIEW_STATE_KEY, s)`, `updateStoredFilters(update)` = `updateStored(VIEW_STATE_KEY, healViewState, (s) => ({ ...s, filters: update(s.filters) }))`.
- `dashboard/sidebarState.ts`: `loadSidebarState` and `saveSidebarState` become one-line calls with `SIDEBAR_KEY` and `healSidebarState`; `isCollapsed` and the constants are untouched.

## Renderer: `renderer/apps/tasks/`

| File | Role |
| --- | --- |
| `index.ts` | `AppDefinition`: id `tasks`, name "Tasks", icon `board`, commands below |
| `TasksApp.tsx` | wiring: `useTasks`, `useProjects`, stored filters, title count, deep link, command handlers |
| `TasksToolbar.tsx` | search, project `Dropdown`, priority toggles, New task, Clear done |
| `TaskBoard.tsx`, `useBoardDrag.ts` | `DndContext`, sensors, `DragOverlay`; drag state as ids per column |
| `TaskColumn.tsx`, `SortableTaskCard.tsx` | droppable column with count and add button; sortable wrapper |
| `TaskCard.tsx` | presentational, imports nothing from dnd-kit; used by the column, the overlay and the dossier cell |
| `TaskDialog.tsx`, `useTaskEditor.tsx` | the edit form and its state, remove with Undo |
| `ProjectTasksCell.tsx`, `tasksCell.css` | the dossier cell |
| `tasksModel.ts`, `taskDraft.ts`, `boardDnd.ts`, `boardAnnouncements.ts`, `tasksViewStore.ts` | pure, tested |
| `tasks.css` | `tasks-` classes, tokens only |

Commands (`index.ts`): `{ id: "tasks.new", label: "New task", group: "Tasks", keys: ["n"] }`, `{ id: "tasks.search", label: "Search tasks", group: "Tasks", keys: ["/"] }`, `{ id: "tasks.clear-filters", label: "Clear filters", group: "Tasks" }` (palette; active only while a filter is set). Handlers are withheld while a dialog is open or a drag is active.

Registry: `BASE_APPS = [dashboard, projects, tasks]`, so `go.tasks` is Ctrl/Cmd+3 and the styleguide moves to 4. Deep link `project-ops://open/tasks/<id>` opens that task's dialog (an unknown id just shows the board). Title info: `count` is "N open".

### `tasksModel.ts` (tested in `tests/apps/tasksModel.test.ts`)

```ts
export const NO_PROJECT = "none";                // filter value for "tasks with no project"; never a record id
export const DONE_CAP = 20;

export interface TaskFilters {
  query: string;                                  // words, all must match title, notes, tags or project name (fold())
  project: string | null;                         // null = all; NO_PROJECT; or a project id
  priorities: TaskPriority[];                     // empty = all
}
export const DEFAULT_FILTERS: TaskFilters;        // { query: "", project: null, priorities: [] }
export const filtersActive = (f: TaskFilters): boolean;   // anything but DEFAULT_FILTERS (query trimmed)

export interface ProjectLabel { name: string; removed: boolean }   // removed: the id is not in the list

/** null for no project; "Project removed" (removed: true) when the id is not among the page's (non-hidden) projects. */
export function projectLabel(task: Pick<TaskView, "projectId">, projectsById: ReadonlyMap<string, ProjectView>): ProjectLabel | null;

/** Order kept. A removed project's name for search is "Project removed". */
export function filterTasks(tasks: readonly TaskView[], f: TaskFilters, projectsById: ReadonlyMap<string, ProjectView>): TaskView[];

/** Per-status arrays in the given (stored) order; every status present, possibly empty. */
export function boardColumns(tasks: readonly TaskView[]): Record<TaskStatus, TaskView[]>;

/** Done cut to DONE_CAP unless showAllDone; hiddenDone is how many were cut. Other columns untouched. */
export function capDone(columns: Record<TaskStatus, TaskView[]>, showAllDone: boolean): { columns: Record<TaskStatus, TaskView[]>; hiddenDone: number };

export function taskCounts(tasks: readonly TaskView[]): Record<TaskStatus, number>;

/** Not done, has a due date, and the date is before today (string compare of YYYY-MM-DD). */
export function isOverdue(task: Pick<TaskView, "status" | "due">, todayKey: string): boolean;

/** The card's due text and tone: "Overdue, 3 days" (danger), "Due today" (accent), "Due tomorrow", "Due 12 Dec 2026"; null without a date. Done tasks never get danger. */
export function dueLabel(task: Pick<TaskView, "status" | "due">, todayKey: string): { text: string; tone: StatusTone | null } | null;

/** high -> "accent", low -> "muted", normal -> null (no marker). */
export function priorityTone(p: TaskPriority): StatusTone | null;

/** A project's tasks in board order: open ones (not done) first by status order, then done. */
export function projectTasks(tasks: readonly TaskView[], projectId: string): TaskView[];

export interface TasksIntel { open: number; overdue: number; dueToday: number }
/** Over all tasks: open = not done; overdue as isOverdue; dueToday = not done and due === todayKey. */
export function tasksIntel(tasks: readonly TaskView[], todayKey: string): TasksIntel;

/** Dropdown options: "All projects" (value ""), "No project" (NO_PROJECT), projects by name; plus "Project removed"
 *  for `keepId` when it is set and not in the list, so a stored filter or a task's link is never lost silently. */
export function projectOptions(projects: readonly ProjectView[], keepId: string | null): Option<string>[];

/** Every tag in use, case-insensitively unique, A to Z: the dialog's suggestions. */
export function allTaskTags(tasks: readonly TaskView[]): string[];
```

`todayKey` is always `localDayKey(Date.now())` (`shared/projects/record.ts`), computed by the component; the models take it as an argument and never read the clock. `fold` comes from `projects/projectsModel.ts`, `StatusTone` from `StatusDot`, `Option` from `Dropdown`. The toolbar maps the project filter `null` to the `""` option and back.

### `taskDraft.ts` (tested in `tests/apps/taskDraft.test.ts`)

```ts
/** The form's state. due "" = no date; projectId "" = no project. */
export interface TaskDraft {
  title: string; notes: string; status: TaskStatus; priority: TaskPriority;
  due: string; tags: string[]; projectId: string;
}
export interface TaskDefaults { status?: TaskStatus; projectId?: string | null }

export function draftOf(task: TaskView): TaskDraft;
/** Status "todo", priority "normal", everything else empty, then the defaults. */
export function newDraft(defaults?: TaskDefaults): TaskDraft;
/** Field errors for the form's `error` props; null when it can be saved. Same words as TASK_MESSAGES. */
export function draftProblem(d: TaskDraft): { title?: string; due?: string } | null;
/**
 * With `original` null (a new task): every field, normalised as healTaskPatch does. With an original: only the
 * fields that differ after normalising (line, text, strList, trimmed date, "" -> null); null when nothing changed.
 * Never call it while draftProblem is not null.
 */
export function draftPatch(original: TaskView | null, d: TaskDraft): TaskPatch | null;
```

### `boardDnd.ts` (tested in `tests/apps/boardDnd.test.ts`)

The board keeps its own drag-time arrangement as ids per column; a drop is turned into one `place(id, status, beforeId)`.

```ts
export type BoardOrder = Record<TaskStatus, string[]>;

/** The ids of each (filtered, capped) column as rendered. */
export function orderOf(columns: Record<TaskStatus, readonly { id: string }[]>): BoardOrder;
export const columnIdOf = (status: TaskStatus): string;               // "column:<status>"
export function statusOfColumnId(id: string): TaskStatus | null;     // null for anything else
/** The column holding `id`, where `id` is a task id in `order` or a column id. */
export function containerOf(order: BoardOrder, id: string): TaskStatus | null;

/**
 * The arrangement while `activeId` is over `overId`. Over a column id: to the end of that column. Over a task:
 * before that task (in its column; arrayMove within the same column). Returns the SAME `order` reference when
 * nothing changes (unknown ids, over itself, already there), so a setState with it does not re-render.
 */
export function dragOver(order: BoardOrder, activeId: string, overId: string): BoardOrder;

/**
 * Where to send a drop, from the final arrangement. status = the column holding activeId. beforeId is the next
 * task in the FULL column (all tasks, not just the shown ones), so a drop on a filtered or capped board lands
 * right: if a shown task follows activeId, it is that task; else, if a shown task precedes it, the task that
 * follows that one in the full column (skipping activeId), or null; else (nothing else shown) null = end of column.
 * null when activeId is not in the order.
 */
export function dropTarget(order: BoardOrder, activeId: string, allTasks: readonly { id: string; status: TaskStatus }[]): { status: TaskStatus; beforeId: string | null } | null;

/**
 * A push arrived mid-drag. `fresh` is orderOf() of the new columns. With no active drag, or the active task gone,
 * the result is `fresh`. Otherwise `fresh` with activeId kept in the column where `order` has it, before the id
 * that follows it in `order` when that id is in the same fresh column, else at its end. Ids that are gone drop out,
 * new ids appear where `fresh` has them. Returns `order` itself when the result is equal to it.
 */
export function reconcile(order: BoardOrder, fresh: BoardOrder, activeId: string | null): BoardOrder;
```

`useBoardDrag(columns, allTasks, onPlace)` returns `{ order, activeId, sensors, handlers }`: `onDragStart` sets the active id; `onDragOver` calls `dragOver` only when the over id is in another column; `onDragEnd` calls `dragOver` once more for a same-column move, then `dropTarget`, then `onPlace` (no call when the target equals the task's current status and neighbour); `onDragCancel` resets to `orderOf(columns)`. It runs `reconcile` whenever `columns` changes.

### `boardAnnouncements.ts` (tested in `tests/apps/boardAnnouncements.test.ts`)

Plain strings for dnd-kit's `accessibility.announcements`; structural types, no dnd-kit import.

```ts
export interface TaskSpot { title: string; status: TaskStatus; position: number; size: number }   // position 1-based
type Lookup = (id: string) => TaskSpot | null;          // a task id (or a column id: null) in the current order
interface Ev { active: { id: string | number }; over: { id: string | number } | null }

/** e.g. "Picked up Fix the nav. Position 2 of 5 in To do." / "Fix the nav moved to In progress, position 1 of 3." /
 *  "Fix the nav dropped in Done, position 4 of 4." / "Moving Fix the nav was cancelled. It is back in To do."
 *  Over nothing: "Fix the nav is no longer over a column." An unknown id gives "" (nothing announced). */
export function boardAnnouncements(lookup: Lookup): {
  onDragStart(e: Pick<Ev, "active">): string;
  onDragOver(e: Ev): string;
  onDragEnd(e: Ev): string;
  onDragCancel(e: Pick<Ev, "active">): string;
};
/** The keyboard instructions read when a grip gets focus. */
export const BOARD_INSTRUCTIONS: string;   // "Press space to pick up a task. Use the arrow keys to move it, space to drop it, escape to cancel."
```

### `tasksViewStore.ts` (tested in `tests/apps/tasksView.test.ts`)

```ts
export const TASK_VIEW_KEY = "tasks.view.v1";
export interface TaskViewState { filters: TaskFilters }
/** Never throws. query: a string, cut to 200; project: null, NO_PROJECT or a record id, else null;
 *  priorities: known values only, unique, in TASK_PRIORITIES order. */
export function healTaskView(raw: unknown): TaskViewState;
export const loadTaskView = (): TaskViewState;                 // loadStored(TASK_VIEW_KEY, healTaskView)
export const saveTaskView = (s: TaskViewState): void;          // saveStored
/** For another screen (the dossier cell) before it navigates to the board. */
export function updateStoredTaskFilters(change: (f: TaskFilters) => TaskFilters): void;
```

## Components

```ts
// TaskCard.tsx: common Card; title is a button (Enter opens); project label (muted when removed); priority marker
// as a .tone-* class; due text with its tone; tags as Badge variant="tag". `handle` is the grip, given by the sortable wrapper.
interface TaskCardProps {
  task: TaskView; project: ProjectLabel | null; todayKey: string;
  onOpen(id: string): void;
  handle?: ReactNode; dragging?: boolean; overlay?: boolean;
  compact?: boolean;                     // the dossier cell: no notes excerpt, no project label
}

// SortableTaskCard.tsx: useSortable({ id: task.id }); the grip is an IconButton "grip" (label "Move <title>")
// carrying setActivatorNodeRef, listeners and attributes; transform via CSS.Translate.
interface SortableTaskCardProps { task: TaskView; project: ProjectLabel | null; todayKey: string; onOpen(id: string): void }

// TaskColumn.tsx: useDroppable({ id: columnIdOf(status) }); SortableContext with `ids` (verticalListSortingStrategy);
// heading with STATUS_LABELS and the count of shown tasks; Add button; "Show all N" under Done when hiddenDone > 0.
interface TaskColumnProps {
  status: TaskStatus; ids: string[]; tasksById: ReadonlyMap<string, TaskView>;
  projectOf(task: TaskView): ProjectLabel | null; todayKey: string;
  hiddenDone: number; onShowAllDone(): void;
  onAdd(status: TaskStatus): void; onOpen(id: string): void;
}

// TaskBoard.tsx: DndContext id="tasks-board", collisionDetection closestCorners, PointerSensor
// { activationConstraint: { distance: 6 } }, KeyboardSensor with sortableKeyboardCoordinates; DragOverlay renders TaskCard overlay.
interface TaskBoardProps {
  all: TaskView[];                       // every task, for dropTarget
  columns: Record<TaskStatus, TaskView[]>;   // filtered and capped
  hiddenDone: number; onShowAllDone(): void;
  projectsById: ReadonlyMap<string, ProjectView>; todayKey: string;
  onOpen(id: string): void; onAdd(status: TaskStatus): void;
  onPlace(id: string, status: TaskStatus, beforeId: string | null): void;
  onDragActive(active: boolean): void;   // TasksApp withholds command handlers while true
}

// TasksToolbar.tsx: common Toolbar, TextField search (ref for tasks.search), Dropdown of projectOptions,
// a Badge toggle per priority (pressed), Button "New task", Button "Clear done" (disabled at 0; confirm through useShell().confirm).
interface TasksToolbarProps {
  filters: TaskFilters; onFilters(f: TaskFilters): void;
  projectOptions: Option<string>[];
  doneCount: number; onNew(): void; onClearDone(): void;
  searchRef: RefObject<HTMLInputElement | null>;
}

// TaskDialog.tsx: FormDialog + .form-grid: title (TextField), notes (TextArea), status and priority (Dropdown),
// due (TextField, YYYY-MM-DD, error from draftProblem), project (Dropdown of projectOptions), tags (TagInput).
// Remove (edit mode only) is a footer button. The open TagInput suggestion list is its own Escape layer.
interface TaskDialogProps {
  task: TaskView | null;                 // null = new
  defaults?: TaskDefaults;
  projectOptions: Option<string>[];      // the dialog drops the "All projects" option and labels NO_PROJECT's "" as "No project"
  tagSuggestions: string[];
  onClose(): void;
  onSave(patch: TaskPatch): Promise<boolean>;   // resolves true when saved; the dialog then closes
  onRemove?(): void;
}

// useTaskEditor.tsx: pattern of projects/useProjectEditor.tsx. Remove closes the dialog, then toasts
// "Removed <title>" with Undo -> api.restore(id). Render `dialog` once in the screen.
function useTaskEditor(inputs: {
  api: ReturnType<typeof useTasks>; attempt: ReturnType<typeof useAttempt>; projects: ProjectView[];
}): { dialog: ReactNode; edit(id: string): void; create(defaults?: TaskDefaults): void };

// ProjectTasksCell.tsx: self-contained (its own useTasks, useProjects, useAttempt, useTaskEditor). A MosaicCell
// "Tasks" (span 6, narrowSpan 12) with the project's open tasks as compact TaskCards (at most 6, then "+N more"),
// an "Add task" button (create({ projectId, status: "todo" })) and "Open board"
// (updateStoredTaskFilters(() => ({ ...DEFAULT_FILTERS, project: projectId })), then navigate to the tasks app).
export function ProjectTasksCell(props: { projectId: string }): JSX.Element;
```

`edit` takes an id, not a task, like `useProjectEditor`, so the deep link and the dossier can call it with what they hold; the dialog looks the task up in the live list and closes itself if the task disappears.

Common component changes: `Icon.tsx` gains `board` and `grip`; `IconButton.tsx` accepts `ref` (React 19 ref as a prop) for the drag activator. Both get styleguide coverage through their existing entries.

## Dashboard additions

`renderer/apps/dashboard/intelModel.ts`:

```ts
export type AttentionKind = "missing" | "dirty" | "stale" | "unsorted" | "tasks";

/** One summary row when any task is overdue: { kind: "tasks", projectId: null, name: "Tasks",
 *  detail: "2 tasks overdue", tone: "danger" }; else []. */
export function taskAttention(intel: Pick<TasksIntel, "overdue">): AttentionItem[];
```

- `DashboardApp.tsx` adds `useTasks()`, computes `tasksIntel(tasks, todayKey)`, and passes `[...attentionItems(projects, now), ...taskAttention(intel)]` to the panel and to `statusLine`.
- `statusLine` counts as flagged only project kinds: `flagged = items.filter((i) => i.kind !== "unsorted" && i.kind !== "tasks").length`. Its text and signature are otherwise unchanged; overdue tasks show on the readout and the attention row.
- `AttentionPanel.tsx` switches on `kind` instead of `projectId === null`: `"unsorted"` calls `onUnsorted()`, `"tasks"` calls the new prop `onTasks()` (navigate to the tasks app), the rest `onShow(projectId)`. Its empty hint mentions overdue tasks.
- `StatusPlate.tsx` gains a prop `tasks: { open: number; overdue: number }` and two readouts after Missing: `Tasks` (open count) and `Overdue` (`tone="danger"` when above 0). `statusPlate.css`: the readout grid goes from 6/3/2 to 8/4/2 columns.
- The dashboard sidebar's fold count stays the attention count (it now includes the task row).
- `tests/apps/intelModel.test.ts`: `taskAttention`, and `statusLine` ignoring a `tasks` item.

## Styles

All tokens, 2 px radii, motion only on an action and none under `prefers-reduced-motion`.

`tasks.css`: `tasks-app`, `tasks-toolbar`, `tasks-toolbar-priorities`, `tasks-board`, `tasks-column`, `tasks-column-head`, `tasks-column-title`, `tasks-column-count`, `tasks-column-list`, `tasks-column-empty`, `tasks-column-over` (drop highlight), `tasks-column-more`, `tasks-card`, `tasks-card-head`, `tasks-card-title`, `tasks-card-grip`, `tasks-card-notes`, `tasks-card-meta`, `tasks-card-project`, `tasks-card-project-removed`, `tasks-card-priority`, `tasks-card-due`, `tasks-card-tags`, `tasks-card-dragging` (the placeholder left in the list), `tasks-card-overlay` (the lifted copy), `tasks-card-compact`, `tasks-dialog`.

`tasksCell.css` (loaded by `ProjectTasksCell.tsx`, since the dossier does not load `tasks.css`): `tasks-cell`, `tasks-cell-list`, `tasks-cell-more`, `tasks-cell-actions`, `tasks-cell-empty`. The card classes it needs (`tasks-card*`) live with `TaskCard.tsx`: `TaskCard.tsx` imports a `taskCard.css` holding every `tasks-card*` rule (as `ProjectCard.tsx` brings `projectCard.css`), so the dossier and the board get the same card; `tasks.css` holds the rest.

The board is four equal columns that scroll on their own; under about 900 px it scrolls sideways with each column at least 240 px wide.

## Keyboard, screen readers and motion

- The title button opens the dialog (Enter or Space). The grip `IconButton` is the only drag activator: Space lifts, arrows move between and within columns (`sortableKeyboardCoordinates`), Space drops, Escape cancels. Pointer drags start after 6 px so a click on the title is never a drag.
- Each column's Add button and Done's "Show all" are ordinary buttons in reading order. `n` and `/` work only when no text field has focus, no dialog is open and no drag is active.
- Announcements come from `boardAnnouncements.ts`; `BOARD_INSTRUCTIONS` is the screen-reader instruction text.
- Under `prefers-reduced-motion` the `DragOverlay` gets `dropAnimation={null}` and the sortable transition is off (CSS), so cards jump instead of gliding.

## Security notes

- `tasks.json` is main-only, healed on every read and write; the page sends only ids, a status from a fixed list, and patches healed by `healTaskPatch`.
- No task channel takes a path, URL or command; tasks hold no links. `projectId` is shape-checked, never used to read anything in main.
- `tasks:restore` takes an id and restores only the record main itself kept in memory, so the page cannot inject a record.
- Notes and titles are plain text, stored unencrypted in `tasks.json` and in exports: no secrets.

## Seed data (`scripts/capture-seed.mjs`)

`T0` is 2026-11-20 in the seed, but captures run on the real clock, so the overdue task uses a past date and the other dates are in 2027. Written as `put("tasks.json", { version: 1, items: tasks })` with `createdAt = updatedAt = T0 - n * DAY`.

```js
const task = (n, status, title, over = {}) => ({
  id: `400000000000000${n}`, createdAt: T0 - n * DAY, updatedAt: T0 - n * DAY,
  title, notes: "", status, priority: "normal", due: null, tags: [], projectId: null, ...over,
});
const tasks = [
  task(1, "doing", "Final copy review with the client", { projectId: "1000000000000001", priority: "high", due: "2027-01-15", tags: ["copy"], notes: "Two rounds agreed.\nHome and About first." }),
  task(2, "todo", "Set up redirects from the old domain", { projectId: "1000000000000001", due: "2026-11-25", tags: ["seo"] }),   // overdue
  task(3, "todo", "Rotate the staging API keys", { projectId: "1000000000000002", priority: "high", tags: ["security"] }),
  task(4, "backlog", "Add rate limiting to the public endpoints", { projectId: "1000000000000002" }),
  task(5, "backlog", "Try a lighter photo gallery", { projectId: "1000000000000003", priority: "low", tags: ["idea"] }),
  task(6, "todo", "Renew the Cloudflare plan", { due: "2027-01-10", tags: ["admin"] }),                                        // no project
  task(7, "done", "Write the deployment notes", { projectId: "1000000000000002" }),
];
```

The header comment of the seed script lists the new file and ids.

## Tests

New: `tests/tasks/tasks.test.ts` (heal, patch heal, problems, view), `tests/tasks/order.test.ts` (every `placeTask` rule above), `tests/main/tasksCore.test.ts` (the `updatedAt` rules, null on no-op, edit moving on a status change, `withoutDone`), `tests/apps/{tasksModel,taskDraft,boardDnd,boardAnnouncements,tasksView}.test.ts`. Updated: `tests/ipc.test.ts` (parts), `tests/registry.test.ts` (ids `dashboard, projects, tasks`), `tests/store/bundle.test.ts` (tasks round trip), `tests/apps/intelModel.test.ts`, `tests/apps/sidebarState.test.ts` and the projects view tests stay green unchanged after the `storedState` move.

## Known gaps

- Pointer and keyboard dragging, the drag overlay and the announcements cannot be checked by a capture run; they need a few minutes by hand in `pnpm dev`.
- A card dropped below the 20th Done card lands there and is hidden by the cap until "Show all".
- Only the most recently removed task can be brought back; an older Undo toast then says it is gone. A restart forgets it too.
- A status change from the dialog puts the task at the end of its new column; only a drag picks a position.
- Overdue is by local calendar day on this computer; a due date has no time.
- Tasks of a removed or hidden project stay and show "Project removed"; there is no bulk clean-up.

## Commits (each passes `pnpm typecheck && pnpm test`)

1. `Docs: tasks kanban design` (this file)
2. `Shared: tasks collection and placement` + `tests/tasks/{tasks,order}.test.ts`
3. `Projects: stored view state through one helper` (`storedState.ts`, `viewStore.ts`, `sidebarState.ts`)
4. `Main: tasks store, handlers, export and the useTasks hook` + `tests/main/tasksCore.test.ts`, bundle round trip
5. `Scripts: seed tasks for captures`
6. `Tasks: board, filter and draft models` + `tests/apps/{tasksModel,taskDraft,boardDnd,boardAnnouncements,tasksView}.test.ts`
7. `Tasks: the board screen` (static columns, dialog, registry, icons, deep link; `tests/registry.test.ts`)
8. `Tasks: drag and drop with dnd kit` (dependencies, lockfile, `THIRD_PARTY_NOTICES.md`)
9. `Projects: tasks cell on the dossier`
10. `Dashboard: task readouts and an overdue row` (+ `tests/apps/intelModel.test.ts`)
11. `Docs: tasks screen, collection and channels` (`CLAUDE.md`, `docs/guides/*`, `CHANGELOG.md`, known gaps)

## Where this differs from the plan

- The plan's `tasksCore.ts` had `moveTask` and `withoutDone`; it also gets `editTask`, because `collection.update` keeps a task's array index, which would leave a task moved by the dialog at an arbitrary spot in its new column. Every update goes through one `replaceAll`.
- `replaceAll` keeps the given `updatedAt` (`collectionCore.ts`), so `moveTask` and `editTask` stamp it themselves.
- `restore` is cleared by an exported `forgetRemovedTask()` called in `importData` and `resetData` (`dataTransfer.ts`), and by `clearDone`.
- `TaskCard.tsx` brings its own `taskCard.css`, so the dossier cell renders the same card without loading `tasks.css`.
- `reconcile` takes the fresh `BoardOrder` rather than the task list; `useTaskEditor().edit` takes an id rather than a task.
- The plan's `AttentionPanel` switch is confirmed by the code: it branches on `projectId === null` today, which a task row would hit.

## As built

Where the code differs from the text above (the code wins):

- `fold` lives in `renderer/utils/fold.ts`, not in `projects/projectsModel.ts`; `projectsModel.ts` imports it and re-exports it, and `tasksModel.ts` imports it from the util.
- `TaskDialog` passes `buttonText` to its status and project `Dropdown`s. It also takes an `inline` prop (for the styleguide); no styleguide entry uses it yet.
- `ProjectTasksCell` is `span={12}` with no `narrowSpan`, and its cards sit in an auto-fill grid (`minmax(260px, 1fr)`) under a status label, not in a single column.
- `SortableTaskCard` puts the dnd-kit `listeners` on its wrapper `div`, so a pointer drag starts anywhere on a card; the grip `IconButton` carries `setActivatorNodeRef` and the attributes and is the only keyboard activator (not the only activator, as the keyboard section says).
- A column highlights (`tasks-column-over`) while it holds the lifted card, from the board's drag state, not from a hover test on the column.
- `useBoardDrag(columns, all, tasksById, onPlace, onDragActive)` also returns `spotOf` (the announcements' lookup) and calls `onDragActive`, which `TasksApp` uses to withhold `tasks.new` and `tasks.search`. `TaskColumn` takes a `receiving` prop for the highlight.
- The root class of the screen is `tasks` (with `tasks-center` for the loading, error and empty states), not `tasks-app`; the `tasks-card*` rules are in `taskCard.css` and there is no `tasks-dialog` rule beyond the form class.
- `taskAttention` takes `{ overdue: number }` rather than `Pick<TasksIntel, "overdue">`, and `StatusPlate` gets `tasks` as `{ open, overdue }`. `DashboardApp` passes `statusLine` the merged attention list, which `statusLine` filters.
- The search field clears on Escape before the key reaches the shell (`TasksToolbar`).
- The board's Done cap state (`showAllDone`) is in `TasksApp` and is not stored.
- The reset and import wording in `DataSection.tsx` was updated, as planned; the "Docs" commit (11) is the `CLAUDE.md` update that this section accompanies.

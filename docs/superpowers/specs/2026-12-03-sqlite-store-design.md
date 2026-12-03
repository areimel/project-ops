# SQLite store design

Date: 2026-12-03. Status: approved by the owner. Implementation plan: `docs/superpowers/plans/2026-12-03-sqlite-store.md`.

## Context

All data lives in whole-file JSON collections (`{version, items}` in `userData`): `projects`, `project-roots`, `resource-links`, `dashboard-notes`, `tasks` (new on `feat/tasks-page`), plus `settings.json` and `window-state.json`. Every write rewrites the whole file. The owner wants a real database because **future features need relations and queries** (tasks↔projects, tags across entities, commit history) and for **scale/performance** (write cost proportional to what changed, not the whole file; up to ~750k commit-day rows).

Decisions made with the owner:
- **Database:** a SQLite file in `userData`, through Node's built-in `node:sqlite` (`DatabaseSync`). Electron 45 ships Node 24.22.2 with SQLite 3.53.4, and the system Node 24.12 that vitest runs on has it too. Checked: no native module, nothing for electron-builder to unpack, synchronous like today's store, no network.
  - Docker Postgres and Supabase were rejected. Users would need Docker running, main would need a network client and credentials (which breaks the no-network rule), and an asynchronous driver would ripple through every caller.
- **Schema:** fully normalized. Every list and every nested object gets its own table.
- **Code layer (A):** keep the `Collection` interface (`electron/store/collectionCore.ts`) and the pure core. Swap the JSON IO for a SQL IO, plus one **table mapper** per entity. IPC handlers, features and the page do not change.
- **Settings** move into the database. **Window state** and **logs** stay files.
- **E2E:** Playwright drives the built Electron app in the Xephyr display and covers the data paths.

Goals: no behaviour change visible in the app; existing users' JSON data imported once and kept as a backup; the export/import file format unchanged (bundle v1); a schema ready for later SQL queries.
Non-goals: moving the page's filtering into SQL; a tag dictionary table (tags stay text in join rows; add one by migration when tags gain their own properties); turning import into one DB transaction (keep `applyCollections`' put-back, which works with in-memory caches).
Anti-goals: a native module; any network; a second source of field rules beside `heal()`; losing a user's data on a failed or interrupted migration.

## Design

### Files (new, under `electron/store/`; each under ~300 lines)
- `db.ts`: opens `userData/<brand.packageName>.db` (lazily, once), with `PRAGMA foreign_keys=ON`, `journal_mode=WAL`, `synchronous=NORMAL`. Exposes `getDb()`, `transaction(fn)` and `closeDb()`. `closeDb()` is called from `shutdown()` in `electron/main.ts`.
  - **Damaged file** (open or `PRAGMA quick_check` fails): move it aside to `<name>.db.unreadable-<ts>` (and its `-wal`/`-shm` files), log, and start fresh. This mirrors today's JSON behaviour.
  - **Newer file** (`user_version` greater than the latest migration): open read-only. Every collection's `list()` throws the existing "saved by a newer version" message, and the file is never written.
- `dbCore.ts` (pure, takes a `DatabaseSync`): runs migrations (an ordered array of `{version, name, sql}`, one transaction each, `PRAGMA user_version` set to the latest), and holds the shared row helpers `bool↔int`, `replaceChildRows(table, fk, id, rows)` and `loadChildren(table, fk)`. The last one is one query per table that groups rows by parent id, so reads are never N+1.
- `migrations/001_initial.ts`: the schema below, as SQL text in a TS module, so esbuild bundles it.
- `mappers/<entity>.ts`: a `TableMapper<F>` per entity: `{ table, readAll(db): unknown[] /* raw objects in position order, fed to spec.heal */, insert(db, rec, pos), update(db, rec, pos), delete(db, id), setPositions(db, ids) }`. `heal()` stays the only field-rules source: mappers only rebuild objects from rows and turn records into rows.
- `sqlIo.ts`: `CollectionIo` over SQL. `read()` returns `{version: spec.version, items: mapper.readAll(db)}`. `write(envelope)` diffs the new items against the last list it read or wrote, by id plus JSON equality: removed ids become deletes, new ids become inserts, changed records become updates (main row `UPDATE`, child rows replaced), and changed order becomes position updates, all in one transaction. A failed transaction throws, so the core's "Could not save" path holds. `remove()` (reset) deletes every row of the collection.
  - **Gotcha:** never `INSERT OR REPLACE` a parent row. A replace is a delete, and it would fire `CASCADE` on the record's child rows.
- `collection.ts`: `openCollection(spec)` now picks the spec's mapper from a registry keyed by `spec.name` (`mappers/index.ts`) and uses `sqlIo`. The cache, `createCollection` and the damaged/newer logic are kept unchanged.
- `settings.ts`: same API and cache. `persist` writes the `settings(key, value)` rows in one transaction. The settings version is kept in `meta`. Reset deletes the rows.
- `legacyImport.ts` (+ pure `legacyImportCore.ts`): see below.

### Schema (migration 001)
Every entity table has `id TEXT PRIMARY KEY CHECK(length(id)=16)`, `created_at INTEGER NOT NULL`, `updated_at INTEGER NOT NULL` and `position INTEGER NOT NULL` (list order: tasks depend on it, as do `restore(record, index)` and export order). Booleans are `INTEGER CHECK (x IN (0,1))`, enums are `TEXT CHECK (x IN (...))`, and dates are `TEXT` (`YYYY-MM-DD`). Child tables have composite primary keys, `ON DELETE CASCADE`, and are `WITHOUT ROWID`.

```
meta(key PK, value)                                          -- legacy_import_done, settings_version
settings(key PK, value TEXT /* JSON of one value */)
scan_roots(id, created_at, updated_at, position, path NOT NULL)
projects(id, created_at, updated_at, position, path NOT NULL /* indexed, not UNIQUE: heal() keeps duplicates, as the JSON did */, origin CHECK(scan|manual),
         root_id NULL /* references scan_roots.id, not enforced */,
         missing, hidden, name NULL, description NULL, category NOT NULL DEFAULT '',
         status CHECK(active|paused|archived), pinned, last_opened_at NULL)
  idx: root_id, category, status
project_tags(project_id, position, tag)                PK(project_id, position); idx(tag)
project_links(project_id, key CHECK(repo|site|docs), url)   PK(project_id, key)  -- only non-null links stored
project_sites(project_id PK, client, hosting, launch_date NULL, notes)
project_services(project_id, position, service)        PK(project_id, position)
project_scans(project_id PK, name, description, repo_url, branch, last_commit_at, dirty NULL, scanned_at)
project_stack(project_id, position, stack_id)          PK(project_id, position)
project_commit_days(project_id, day, count CHECK(count>=1))  PK(project_id, day); idx(day)
resource_links(id, created_at, updated_at, position, name, url, group_name NOT NULL DEFAULT '')
notes(id, ..., position, kind CHECK(todo|note), text, done)
tasks(id, ..., position, title, notes, status CHECK(backlog|todo|doing|done), priority CHECK(low|normal|high),
      due NULL, project_id NULL /* references projects.id, not enforced */)  idx: project_id, status
task_tags(task_id, position, tag)                      PK(task_id, position); idx(tag)
```
Mapping notes:
- An empty site or scan still gets its own row, so `readAll` always rebuilds the full nested object.
- `projects.json` stays capped at 2000 records by `spec.max`. Limits remain in `shared/`.

**Cross-entity references (my call, after the builder check):** `projects.root_id` and `tasks.project_id` are **indexed reference columns, not foreign-key constraints**. They are stored exactly as `heal()` gives them, so today's behaviour holds:
- a task on a removed or imported-away project keeps its id and shows "Project removed";
- SQL never changes a row behind the in-memory cache;
- `applyCollections`' put-back stays correct.

Foreign keys with `ON DELETE CASCADE` are used only from child tables (tags, links, site, scan, stack, commit days, task tags) to their own parent row, where the whole record is written together. Joins on the reference columns work for later features, and a later migration can add enforcement once the features own the cleanup.

`COLLECTION_NAMES` in `electron/store/bundle.ts` is still put in parent-first order (roots, projects, links, notes, tasks) and reset clears in reverse order. Nothing requires this today; it's for any later enforced references. The bundle format is unchanged.

**Newer database (my call):**
- Settings read as defaults and the app runs, as today.
- Collections throw the newer-version message.
- **Reset** moves the whole `.db` (with its `-wal` and `-shm` files) aside to `<name>.db.newer-<ts>` and starts fresh. This matches today's "reset also clears a newer file".

### One-time JSON import (legacy)
Runs in `getDb()` after migrations. There is **one marker per file** (`meta.legacy:<name>`), so each file is imported once.

**A newer legacy file (my call):** that file's marker is not set. Its collection reports newer, so `list()` throws the same message as today, until an updated app imports it.
1. Read each legacy JSON file through the existing `jsonStore` read plus `createCollection` (read-only IO), so heal and the damaged/newer classification are reused exactly.
2. Insert everything, settings included, in one transaction, parents first, then set `legacy_import_done`.
3. Only after the commit, rename each file to `<name>.json.migrated-<ts>`. That file is the backup.

Edge cases:
- A crash before the commit leaves the files untouched and the import runs again next launch.
- A rename that fails is logged, and the marker stops a second import.
- A **newer** JSON file is left in place, not imported, its collection reads as newer, and the event is logged.
- A **damaged** one is quarantined as today.
- No legacy files: just set the marker.

**Downgrade is not supported (owner's decision).** The `.migrated-*` files are the backup, and export/import moves data between versions. Document this in CLAUDE.md under Known gaps / Product limits.

`window-state.json` is untouched. `jsonStore.ts` stays for window state and the legacy read.

### Build and testing infrastructure
- Check that `node:sqlite` stays external in `scripts/build-electron.mjs` (esbuild `platform: "node"` already treats `node:*` as external; verify that `dist-electron/main.js` `require`s it). Check that `scripts/check-release.mjs` still passes.
- vitest: unit tests open `new DatabaseSync(":memory:")`. Silence the ExperimentalWarning in the vitest setup or accept it, but tests must not depend on it.
- **DRY refactor of the scripts:** move `displayAlive`/`clearDeadDisplay`/`ensureDisplay`/`stopDisplay` out of `scripts/capture.mjs` into `scripts/lib/display.mjs`, and the seeding out of `scripts/capture-seed.mjs` into `scripts/lib/seed.mjs` (an exported `seedProfile(dir, {light})`). The CLIs keep their behaviour. Playwright reuses both.
  - The seed keeps writing **legacy JSON**, so every seeded e2e run also exercises the migration path.
- **Playwright:** add `@playwright/test` (root devDependency), `playwright.config.ts`, `e2e/*.spec.ts`, a fixture `e2e/app.ts` and the script `pnpm test:e2e`.
  - The fixture calls `ensureDisplay()`, seeds a temp profile, and runs `_electron.launch({ executablePath: node_modules/.bin/electron, args: ["--no-sandbox","--ozone-platform=x11",`--user-data-dir=${dir}`, ROOT], env: {...env, DISPLAY: ":77", WAYLAND_DISPLAY unset} })`.
  - `relaunch()` reopens the same profile. Use `workers: 1`.
  - Export and import stub `dialog.showSaveDialog`/`showOpenDialog` via `electronApp.evaluate` (main process).
  - The build runs first (`vite build --configLoader runner && pnpm build:electron`). Add `e2e` to the root tsconfig include; vitest keeps only `tests/**/*.test.ts`. CI stays typecheck plus unit, since e2e needs Xephyr.

## Success criteria (baseline first)

Before any store change:
1. Run `pnpm typecheck && pnpm test` on the worktree and record the counts.
2. Capture the dashboard, the grid, the atlas-site dossier, Tasks, and Settings > Data (seeded, dark and light) to `/tmp/claude-1000/s/422481896982/scratchpad/baseline/`.
3. Record the page facts those screens show: card counts, plate counts, notes, links and task columns.

These become the e2e expectations, and the **baseline e2e suite must pass on the JSON version before the migration starts**. The same suite must pass unchanged afterwards.

E2E specs (`e2e/`):
- `screens.spec`: seeded data renders on dashboard, grid (5 visible, archived hidden), dossier, tasks (counts per column) and settings.
- `persistence.spec`: edit a project's name and tags, pin, add/check/remove a note, add a resource link, create and move a task, switch mode to light; relaunch and see everything kept in order.
- `transfer.spec`: export, reset, empty, import, data back.
- `migration.spec` (post-migration): after the first launch `<pkg>.db` exists, the JSON files are renamed `.migrated-*`, and a second launch shows the same data; an empty profile launches clean; a garbage `.db` is quarantined and the app opens empty; a newer `user_version` shows the newer-version error and does not write the file.

Unit tests (`tests/store/`):
- migrations on `:memory:` (`foreign_key_check` empty, `user_version`, idempotent re-run);
- a round trip per mapper (healed record → rows → `readAll` → heal → deep-equal), including empty site/scan, null links, 400 commit days, tags order;
- **the existing `collection.test.ts` behaviour run over both IO backends** (a parametrized `describe.each`);
- the diff writer (only changed rows touched; an order-only change; no cascade on update);
- reference ids kept as given (a dangling task.projectId survives a write);
- settings table round trip;
- legacy import: none, ok, damaged, newer, interrupted then retried, rename failure;
- the bundle order constant.

## Approaches

- Database: SQLite via node:sqlite (picked); Postgres in Docker and Supabase in Docker rejected (Docker on every user machine, network client and credentials in main against the no-network rule, async driver through every caller).
- Code layer: (A) keep Collection + one table definition per entity (picked: least churn, IPC/features/page unchanged); (B) repositories per entity (churn, no visible gain); (C) ORM/query builder (new dependency, thin node:sqlite support, a second schema description beside heal()).
- Schema depth: fully normalized (picked by the owner) over hybrid or a JSON document table.

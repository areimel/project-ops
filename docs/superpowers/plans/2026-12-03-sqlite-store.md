# SQLite store Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move every collection and the settings from whole-file JSON to one SQLite file with a fully normalized schema. Nothing visible in the app changes, existing JSON data is imported once, and Playwright e2e tests prove it.

**Architecture:**
- The `Collection` interface and its pure core (`electron/store/collectionCore.ts`) stay. Only the `CollectionIo` changes.
- A generic **table engine** turns a declarative `TableDef` (main columns plus child tables) into SQL reads and row-level writes.
- `sqlIo` diffs each new list against the last one and writes only what changed, in one transaction.
- The database comes from `node:sqlite` (`DatabaseSync`), opened only in main.

**Tech Stack:** Electron 45 (Node 24.22, SQLite 3.53), `node:sqlite`, TypeScript strict, vitest, `@playwright/test` (`_electron`), Xephyr.

**Spec:** `docs/superpowers/specs/2026-12-03-sqlite-store-design.md` (read it; this plan argues from it).

## Global Constraints

- No native modules and no network. `node:sqlite` only.
- One source of field rules: the `heal()` functions in `shared/`. SQL `CHECK` constraints mirror them; they never replace them.
- The `Collection` interface, the IPC channels, the features and the page are unchanged. The export bundle format stays `{format, version: 1, ...}`.
- DB file: `userData/${brand.packageName}.db` (`project-ops.db`), with `PRAGMA foreign_keys=ON`, `journal_mode=WAL`, `synchronous=NORMAL`.
- Cross-entity references (`projects.root_id`, `tasks.project_id`) are indexed columns, **not** foreign keys. Foreign keys with `ON DELETE CASCADE` run only from child tables to their own parent.
- Never `INSERT OR REPLACE` a parent row.
- `layering`: `electron/store/*Core.ts`, `sql/*` and `mappers/*` never import `electron`, so vitest can load them.
- Files stay under ~300 lines. Two spaces, double quotes, semicolons. Commits are prefixed by area and end with the attribution lines from the session.
- Run `pnpm typecheck && pnpm test` after every task and check the exit status. Never pipe a gate through `tail` or `grep`.
- Captures and e2e windows run only in the Xephyr display (`DISPLAY=:77`), never on the desktop.
- Downgrade is not supported (documented, not coded).

## Review Focus

1. **A record whose child lists are emptied** (all tags removed, a link cleared, `commitDays` back to `[]`) must read back empty, with no stale child rows. Pinned in Task 4 (`update clears child rows`).
2. **A scan that touches 2000 projects with 372 commit days each** must finish in one transaction in reasonable time, rather than one per record. Pinned in Task 5 (`replaceAll of 2000 records writes in one transaction under 2 s`).
3. **An app crash between the legacy import's commit and the file renames** must not cause a second import. Pinned in Task 7 (`marker set before renames; rename failure still marks`).
4. **An order-only change** (a task dragged between positions, or `restore` at an index) must survive a relaunch in that order. Pinned in Task 5 (`order-only change persists positions`) and in the e2e persistence spec.
5. **Unicode, line breaks and the maximum lengths** (4000-char notes, 2048-char URLs, emoji tags) must round-trip byte for byte. Pinned in Task 4's round-trip fixtures.

---

### Task 1: Shared display and seed helpers (Scripts)

**Files:**
- Create: `scripts/lib/display.mjs`, `scripts/lib/seed.mjs`
- Modify: `scripts/capture.mjs` (import from lib; delete the moved functions), `scripts/capture-seed.mjs` (a thin CLI over `seedProfile`)

**Interfaces:**
- Produces:
  - `display.mjs` exports `DISPLAY_NUM` (string, `APP_CAPTURE_DISPLAY || "77"`), `displayAlive(): boolean`, `ensureDisplay(): Promise<void>`, `stopDisplay(): void` and `takeLock()/dropLock()` (unchanged behaviour). It has no top-level side effects.
  - `seed.mjs` exports `seedProfile(dir: string, opts?: { light?: boolean }): void` and writes exactly what `capture-seed.mjs` writes today.

- [ ] Move the code without changing behaviour. `node scripts/capture-seed.mjs /tmp/x` must give byte-identical files to the old script: diff against a run of `git stash`'s version.
- [ ] Verify with `node scripts/capture.mjs --out <scratch>/t1.png --delay 4000`. Expected: a PNG of the dashboard.
- [ ] Commit `Scripts: shared display and seed helpers`.

### Task 2: Playwright harness and baseline e2e suite on JSON (Tests)

**Files:**
- Create: `playwright.config.ts`, `e2e/app.ts` (fixture), `e2e/screens.spec.ts`, `e2e/persistence.spec.ts`, `e2e/transfer.spec.ts`
- Modify: `package.json` (devDependency `@playwright/test`; script `"test:e2e": "vite build --configLoader runner && pnpm build:electron && playwright test"`), `tsconfig.json` (`include` adds `"e2e"`, `"playwright.config.ts"`), `.gitignore` (`test-results/`, `playwright-report/`)

**Interfaces:**
- Consumes: `ensureDisplay`, `DISPLAY_NUM`, `seedProfile` (Task 1).
- Produces: `e2e/app.ts` exports a Playwright `test` with fixtures:
  - `profile: string`: a fresh temp dir, seeded unless `test.use({ seed: "empty" | "seeded" | "light" })`.
  - `launch(link?: string): Promise<{ app: ElectronApplication; page: Page }>`, which closes any previous instance.
  - `relaunch()`: the same profile, a new process.
  - `stubDialogs(app, { save?: string; open?: string })`: replaces `dialog.showSaveDialog`/`showOpenDialog` in main via `app.evaluate`.
  - The launch uses `executablePath` = `node_modules/.bin/electron` resolved to the real binary (`require("electron")`), `args ["--no-sandbox","--ozone-platform=x11",`--user-data-dir=${profile}`, ROOT]`, and `env` = process.env plus `DISPLAY=:${DISPLAY_NUM}`, without `WAYLAND_DISPLAY`. Config: `workers: 1`, `testDir: "e2e"`.

- [ ] Write `screens.spec.ts` from the baseline facts (`<scratchpad>/baseline/baseline.md`, recorded by the controller before this task):
  - the dashboard plate counts;
  - the grid shows the seeded visible cards (old-brochure archived, so hidden);
  - the dossier `open/projects/1000000000000001` shows atlas-site's client and links;
  - Tasks shows the seeded per-column counts;
  - Settings opens.
- [ ] Write `persistence.spec.ts`:
  - through the UI, rename quiet-garden and add a tag, pin harbor-api, add a to-do and check it, remove a note (no Undo), add a resource link, create a task and move it to another column, and set mode to light;
  - `relaunch()`, then assert each change and the task's column order.
- [ ] Write `transfer.spec.ts`:
  - stub the save dialog to `<profile>/export.json` and call Settings > Data > Export (UI or `window.app.invoke("data:export")`, whichever the code exposes; check `shared/ipc/data.ts`);
  - reset (the confirm goes through the UI), assert empty;
  - stub the open dialog and import, assert the data is back.
- [ ] Run `pnpm test:e2e`. Expected: all pass **on the JSON store**. This is the baseline gate.
- [ ] Commit `Tests: Playwright e2e harness and baseline suite`.

### Task 3: Connection, migrations, schema 001 (Store)

**Files:**
- Create:
  - `electron/store/sql/dbCore.ts`: pure, takes a `DatabaseSync`;
  - `electron/store/sql/dbOpen.ts`: uses fs, never `electron`;
  - `electron/store/db.ts`: electron;
  - `electron/store/migrations/index.ts`, `electron/store/migrations/001_initial.ts`.
- Test: `tests/store/db.test.ts`

**Interfaces:**
- Produces:
  - `interface Migration { version: number; name: string; sql: string }` and `MIGRATIONS: readonly Migration[]` (versions 1..n, ascending).
  - `configure(db: DatabaseSync): void` sets the pragmas.
  - `migrate(db: DatabaseSync, migrations?: readonly Migration[]): { newer: boolean }`. When `user_version` is higher than the last migration it returns `{newer: true}` and touches nothing. Otherwise it applies each pending migration in its own transaction and sets `user_version`.
  - `transaction<T>(db: DatabaseSync, fn: () => T): T`: `BEGIN IMMEDIATE`/`COMMIT`, `ROLLBACK` and rethrow on error. A nested call just runs `fn` (depth counter per db, kept in a `WeakMap`).
  - `getMeta(db, key): string | null` and `setMeta(db, key, value): void`.
  - `openStore(path: string, opts: { now(): number; warn(msg: string): void }): { db: DatabaseSync; newer: boolean }`:
    - a missing file is created;
    - if open, `PRAGMA quick_check` or `migrate` throws `SQLITE_NOTADB`/corrupt, it closes, renames `path`, `-wal` and `-shm` to `${path}.unreadable-${now}${suffix}`, warns, and opens fresh;
    - a newer file is reopened with `{ readOnly: true }`.
  - `moveAsideNewer(path, now)`: the newer rename used by reset.
  - `db.ts` exports `getDb(): DatabaseSync` (lazy, path `join(app.getPath("userData"), `${brand.packageName}.db`)`), `isDbNewer(): boolean`, `resetNewerDb(): void` (close, `moveAsideNewer`, reopen) and `closeDb(): void`.
- Schema 001: exactly the spec's table list, with these column names: `id, created_at, updated_at, position` on every entity table; child tables `project_tags(project_id, position, tag)`, `project_links(project_id, key, url)`, `project_sites(project_id, client, hosting, launch_date, notes)`, `project_services(project_id, position, service)`, `project_scans(project_id, name, description, repo_url, branch, last_commit_at, dirty, scanned_at)`, `project_stack(project_id, position, stack_id)`, `project_commit_days(project_id, day, count)`, `task_tags(task_id, position, tag)`; plus `meta(key, value)` and `settings(key, value)`. Indexes as in the spec.

- [ ] Write the tests:
  - `migrate on :memory: sets user_version to MIGRATIONS.length and creates every table` (check `sqlite_master` names);
  - `migrate twice is a no-op`;
  - `foreign_key_check is empty`;
  - `user_version above the last migration returns newer and creates nothing`;
  - `transaction rolls back on throw and nests`;
  - `openStore on a garbage file quarantines it and opens fresh` (temp dir, file content `"not a db"`);
  - `openStore on a newer file opens read-only` (a write throws);
  - `CHECK rejects status 'nope'` (a raw insert throws).
- [ ] Implement the code and run `pnpm test tests/store/db.test.ts` until it passes. Then confirm `pnpm build:electron` keeps `require("node:sqlite")` in `dist-electron/main.js` (`grep -c 'node:sqlite'`). If esbuild bundles it instead, add it to `external` in `scripts/build-electron.mjs`.
- [ ] Commit `Store: SQLite connection and migration 001`.

### Task 4: Table engine and the table definitions (Store)

**Files:**
- Create: `electron/store/sql/tableDef.ts` (types), `electron/store/sql/tableEngine.ts`, `electron/store/mappers/projects.ts`, `mappers/roots.ts`, `mappers/resourceLinks.ts`, `mappers/notes.ts`, `mappers/tasks.ts`, `mappers/index.ts`
- Test: `tests/store/tableEngine.test.ts`, `tests/store/mappers.test.ts`

**Interfaces:**
- Produces (`tableDef.ts`):
```ts
export type ColType = "text" | "int" | "bool";              // bool <-> 0/1; null passes through
export interface Col { column: string; path: string; type: ColType }   // path: field in the record, dotted for nested ("site.client")
export type Child =
  | { kind: "row"; table: string; path: string; cols: Col[] }                  // one row; cols' paths relative to `path`
  | { kind: "list"; table: string; path: string; column: string }              // ordered string[] via position
  | { kind: "map"; table: string; path: string; keyColumn: string; valueColumn: string } // only non-null values stored
  | { kind: "tuples"; table: string; path: string; cols: { column: string; type: ColType }[] }; // [a, b][] ordered by position or the first column
export interface TableDef { table: string; fk: string; cols: Col[]; children: Child[] }
```
- Produces (`tableEngine.ts`, every function takes `db: DatabaseSync, def: TableDef`):
  - `readAll(db, def): Record<string, unknown>[]` returns raw objects `{id, createdAt, updatedAt, ...fields}` in `position` order. Each child table is read with **one query**, grouped by fk. A missing `row` child leaves `path` undefined, and heal fills the default.
  - `insertRecord(db, def, rec, position)`.
  - `updateRecord(db, def, rec, position)`: an `UPDATE` of the main row, then each child table's rows deleted and reinserted for that id.
  - `deleteRecord(db, def, id)`, `setPosition(db, def, id, position)` and `deleteAll(db, def)`.
  - Prepared statements are cached per db and SQL string.
- Produces (`mappers/index.ts`): `TABLE_DEFS: Record<string, TableDef>` keyed by spec name (`projects`, `project-roots`, `resource-links`, `dashboard-notes`, `tasks`) and `PARENT_FIRST: readonly string[] = ["project-roots", "projects", "resource-links", "dashboard-notes", "tasks"]`.
- `projects` def:
  - children: `row` project_sites at `site`; `list` project_services at `site.services`; `row` project_scans at `scan`; `list` project_stack at `scan.stack`; `tuples` project_commit_days at `scan.commitDays` (`day` text, `count` int; no position column, ordered by day); `list` project_tags at `tags`; `map` project_links at `links`.
  - `kind: "row"` for `scan` must come before its nested lists.
  - A `tuples` child with no position orders by its first column.

- [ ] Write `tableEngine.test.ts` on `:memory:` with `migrate` (the real schema), using the projects def:
  - `insert then readAll returns the record`;
  - `update clears child rows` (tags `[]`, links all null, commitDays `[]`, so no rows remain in those tables for the id);
  - `update does not cascade-delete other records' rows`;
  - `deleteRecord removes child rows via CASCADE`;
  - `readAll orders by position`.
- [ ] Write `mappers.test.ts`: for each def, `heal(readAll(insert(heal(fixture))))` deep-equals `heal(fixture)`. Fixtures include:
  - an empty site and scan; null links; 400 commit days;
  - 20 tags with emoji; a 4000-char multi-line note; a 2048-char URL;
  - a task with a `projectId` that matches no project (kept as given).
- [ ] Implement until green.
- [ ] Commit `Store: table engine and normalized table definitions`. If the projects definition makes the diff large, split it into two commits: engine plus small defs, then projects.

### Task 5: SQL collection IO (Store)

**Files:**
- Create: `electron/store/sql/sqlIo.ts`
- Modify: `tests/store/collection.test.ts` (parametrize), `tests/store/fixtures.ts` (adds `FIXTURE_DEFS` and a test migration for the fixture specs' tables)
- Test: `tests/store/sqlIo.test.ts`

**Interfaces:**
- Consumes: Task 3 `transaction`, Task 4 engine.
- Produces: `createSqlIo(opts: { db: () => DatabaseSync; def: TableDef; version: number; newer: () => boolean; now?: () => number; newId?: () => string }): CollectionIo`.
  - `read()` returns `{version: newer() ? version + 1 : version, items: readAll}`, so the core's newer logic fires unchanged.
  - `write(envelope)` diffs against the last items it read or wrote (`Map<id, JSON string>`), then in one `transaction`: deletes, then inserts, then updates of changed records, then `setPosition` for every id whose index moved.
  - `remove()` runs `deleteAll`.
  - No `quarantine`: damage is handled by `openStore`.

- [ ] Parametrize `collection.test.ts` with `describe.each([["memory", memoryIo], ["sql", sqlIo]])`. Every existing case runs on both backends. Assertions on `state.file` stay memory-only; for SQL, they use `list()` after reopening `createCollection` on the same db.
- [ ] Write `sqlIo.test.ts`:
  - `unchanged write touches no rows` (spy on `db.prepare`, or check `changes()`);
  - `order-only change persists positions` (reorder, then reopen: same order);
  - `restore at index persists order`;
  - `replaceAll of 2000 records writes in one transaction under 2 s`;
  - `a failed write throws and keeps the old state` (drop a table to force failure, then expect the "Could not save" message from the core);
  - `newer() true makes list() throw the newer message`.
- [ ] Implement until green.
- [ ] Commit `Store: SQL collection IO with row-level diffs`.

### Task 6: Settings in SQLite (Store)

**Files:**
- Create: `electron/store/sql/settingsRows.ts` (pure)
- Modify: `electron/store/settings.ts`
- Test: `tests/store/settingsRows.test.ts`

**Interfaces:**
- Produces:
  - `readSettingsRows(db): { version: number; values: Record<string, unknown> } | undefined`: undefined when there are no rows and no `meta.settings_version`;
  - `writeSettingsRows(db, s: Settings, version: number): void`: one row per key (`value` is JSON), plus `meta.settings_version`, in one transaction;
  - `clearSettingsRows(db): void`.
- `settings.ts` keeps its API:
  - `getSettings` classifies `readSettingsRows(getDb())` with `classifySettingsFile` (unchanged);
  - when `isDbNewer()` is true, settings are defaults and never written;
  - the `damaged` path goes away;
  - `resetSettings` calls `clearSettingsRows` unless the database is newer.

- [ ] Write the tests: `round trip`, `unknown keys in rows are healed away`, `a newer settings_version classifies as newer`, `clear empties`.
- [ ] Implement, then run the gates.
- [ ] Commit `Store: settings in SQLite`.

### Task 7: One-time JSON import (Store)

**Files:**
- Create: `electron/store/legacyImportCore.ts` (pure apart from the callbacks it's given), `electron/store/legacyImport.ts` (electron: jsonStore paths, renames)
- Test: `tests/store/legacyImport.test.ts`

**Interfaces:**
- Consumes: `TABLE_DEFS`, `PARENT_FIRST`, engine `insertRecord`, `transaction`, `getMeta/setMeta`, `writeSettingsRows`, `createCollection` (read-only io).
- Produces: `importLegacy(db, sources: LegacySource[], settings: LegacySettings | null): LegacyResult`.
  - `LegacySource = { name: string; spec: CollectionSpec<unknown>; read: () => unknown /* parsed JSON; undefined = missing; throws = unreadable */ }`.
  - `LegacyResult = { imported: string[]; newer: string[]; damaged: string[]; missing: string[] }`.
  - Behaviour:
    - Sources run in `PARENT_FIRST` order, all in one transaction.
    - A source already marked `legacy:<name>` is skipped.
    - Each source is read through `createCollection(spec, { read, write: () => { throw ... } })`, so heal, id and timestamp rules are reused.
    - `list()` throwing newer puts the name in `newer`, and its marker is not set.
    - A damaged file goes in `damaged` and is marked.
    - A missing file is marked.
    - Settings go through `classifySettingsFile` and `writeSettingsRows` under the marker `legacy:settings`.
  - The `legacyImport.ts` wrapper runs it from `getDb()` after `migrate`:
    - renames `<name>.json` to `<name>.json.migrated-<ts>` for `imported`, and to `.unreadable-<ts>` for `damaged`, only after the commit;
    - logs a failed rename and carries on;
    - keeps `newer` names in a set that `isLegacyNewer(name)` exposes to `openCollection`.

- [ ] Write the tests (in-memory db, fake sources):
  - `imports all five in parent order with ids and timestamps kept`;
  - `second run imports nothing`;
  - `newer source is not marked and reported`;
  - `damaged source is marked and reported`;
  - `a throw mid-import rolls back every collection and sets no marker`;
  - `marker set before renames; rename failure still marks` (the wrapper's pure helper `planRenames(result, now)` returns the from/to pairs);
  - `settings imported`.
- [ ] Implement, then run the gates.
- [ ] Commit `Store: one-time import of the JSON files`.

### Task 8: Wire the store to SQLite (Store)

**Files:**
- Modify:
  - `electron/store/collection.ts`: `openCollection` builds `createSqlIo({ db: getDb, def: TABLE_DEFS[spec.name], version: spec.version, newer: () => isDbNewer() || isLegacyNewer(spec.name) })` and throws for a spec with no def;
  - `electron/store/bundle.ts`: `COLLECTION_NAMES = PARENT_FIRST`, and `clearCollections` clears in reverse order;
  - `electron/store/dataTransfer.ts`: `resetData` calls `resetNewerDb()` when `isDbNewer()`;
  - `electron/main.ts`: `shutdown()` calls `closeDb()` last.
- Test: `tests/store/bundle.test.ts` (`COLLECTION_NAMES is parent-first`, `clear runs children first`)

- [ ] Update the bundle tests, then implement and run the gates.
- [ ] Run `pnpm build:release` (expected: passes `check-release.mjs`).
- [ ] Run `pnpm test:e2e`. Expected: the Task 2 baseline suite passes unchanged against SQLite, on seeded legacy JSON, so through the import.
- [ ] Commit `Store: collections on SQLite, parent-first bundle order`.

### Task 9: Migration and recovery e2e (Tests)

**Files:**
- Create: `e2e/migration.spec.ts`

- [ ] Write the tests:
  - `first launch imports JSON`: `project-ops.db` exists, each seeded `*.json` is now `*.json.migrated-*`, `window-state.json` is untouched, and the grid shows the seeded cards;
  - `second launch shows the same data and imports nothing` (the mtimes of `.migrated` files are unchanged);
  - `empty profile launches clean` (the dashboard empty state, a db created);
  - `garbage db is quarantined`: write `project-ops.db` = `"garbage"` before launch; the app opens empty and `project-ops.db.unreadable-*` exists;
  - `newer db shows the newer message and is not written`: create the db with `PRAGMA user_version = 999` through `node:sqlite` in the test; the grid shows the error text; the file's mtime and size are unchanged after closing;
  - `reset on a newer db starts fresh`.
- [ ] Run `pnpm test:e2e` until everything is green.
- [ ] Commit `Tests: migration and recovery e2e`.

### Task 10: Docs (Docs)

**Files:**
- Modify:
  - `CLAUDE.md`: the opening paragraph, the Layout (`store/` entries, `scripts/lib`, `e2e/`), the Commands (`pnpm test:e2e`), "How it fits together" (Collections), "Stored data" (the db file, its tables, the `.migrated-*` backups, damaged and newer handling, which files remain), "Verifying without a person" (the seed writes legacy JSON, which the first launch imports) and Known gaps (downgrade unsupported, e2e not in CI);
  - `docs/guides/not-built.md` (remove the SQLite section);
  - `docs/guides/projects.md` (a new stored field now also touches its `TableDef` and a migration);
  - `CHANGELOG.md` (a new entry with a version containing a digit; the parser rules are in CLAUDE.md);
  - `AGENTS.md`, if it repeats the store description.

- [ ] Edit, then run the gates (`tests/changelog.test.ts` parses the CHANGELOG).
- [ ] Commit `Docs: SQLite store in CLAUDE.md, guides and changelog`.

### Task 11: Review, finish, PR

- [ ] Run a code review of `git diff feat/tasks-page...HEAD` against the spec, fix what holds up, and commit `Store: fixes from review`.
- [ ] Rerun the gates, `pnpm build:release` and `pnpm test:e2e`. Capture the dashboard, grid, dossier and tasks, and compare them with the baseline captures.
- [ ] Merge: confirm `git -C <main checkout> status --short` is empty (if not, stop and ask the owner). Then:
  1. `git merge feat/tasks-page` into `feat/sqlite-store` if it moved, and rerun the gates;
  2. in the main checkout, `git merge --no-ff feat/sqlite-store`;
  3. `git worktree remove ../project-ops-sqlite`;
  4. `git branch -d feat/sqlite-store`.
- [ ] `git push -u origin feat/tasks-page`, then `gh pr create --base main --head feat/tasks-page`. The body covers the tasks board, the SQLite store, the schema, the migration, the test results and the downgrade limit, and ends with the attribution lines. Do not merge the PR.

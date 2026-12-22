# The projects feature: task guide

How the pieces fit is in `CLAUDE.md` ("How it fits together"). This guide lists what to touch for the common changes and where each test lives. Terms: a **record** is a stored project (with a real path, main only); a **view** (`ProjectView`) is what the page gets, with no path; a **patch** is what the page may send back, healed by `healProjectPatch`; a **scan** reads folders under the scan roots.

Always finish with `pnpm typecheck && pnpm test` and check the exit status. Before changing card, dialog or dossier markup, read the matching sheets in the styleguide (`docs/guides/styleguide.md`; the project card, trait rows, dossier cells and dialog form are under `renderer/apps/styleguide/entries/patterns/`).

## Where each test lives

| Area | Test file |
| --- | --- |
| Record heal, patch heal, `toProjectView`, roots, `healLink` | `tests/projects/heal.test.ts` |
| Launcher table (ids, argv per platform) | `tests/projects/launchers.test.ts` |
| Markers, skip list, stack, meta, category hint, `mergeScan` | `tests/main/projectScanCore.test.ts` |
| Git parsers, remote URL cleaning, config parsing and the allowlist, HEAD and origin from files | `tests/main/gitInfoCore.test.ts` |
| Child environment, PATH lookup, `isInside`, launcher choice, bundle names | `tests/main/launchCore.test.ts` |
| Root counts, `afterRootRemoved`, `scanFacts`, `gitTargets`, `finishScan` | `tests/main/projectsCore.test.ts` |
| Folder display text (`displayPath`) | `tests/main/files.test.ts` |
| Export, import, reset | `tests/store/bundle.test.ts` |
| Search, filters, sort, facets | `tests/apps/projectsModel.test.ts` |
| Serial rules, codes, `assignSerials` | `tests/projects/serial.test.ts` |
| Serial codes settings block | `tests/settings/serialCodesModel.test.ts` |
| Tag cycle, rail tags, reveal, stored view state, card model | `tests/apps/projectsView.test.ts` |
| Edit form and the patch it sends | `tests/apps/projectDraft.test.ts` |
| Dossier model (serial, barcode, site rows, timeline) | `tests/apps/dossierModel.test.ts` |
| Settings pickers and scan summary | `tests/projectsSettingsModel.test.ts` |
| `pushStore` | `tests/pushStore.test.ts` |

## Add a field to the project record

Example: a `notes` text the owner types.

1. `shared/projects/record.ts`: add the field to `ProjectFields`, a limit to `PROJECT_LIMITS`, and its line in `healProject` (use the helpers in `shared/collections/heal.ts`). A field with a default needs no `version` bump: an old file heals to the default. A change of meaning does need a bump and a migration in `healProject`.
2. `shared/projects/patch.ts`: if the owner edits it, add it to `ProjectPatch` and `healProjectPatch` (an invalid value drops the key).
3. `shared/projects/view.ts`: add it to `ProjectView` and `toProjectView`. If the edit form must tell "set by you" from "detected", follow `overrides` and `detected`.
4. (A field only main writes, like `lastOpenedAt`, skips the patch step: `healProjectPatch` must keep ignoring it.) Records are built by hand in two places that need the new field: `newManualProject` in `electron/features/projectsCore.ts` and the new-record literal in `mergeScan` in `electron/features/projectScanCore.ts`.
5. Storage: add the column to the `TableDef` in `electron/store/mappers/projects.ts` (a scalar goes in `cols` with its path and type `text`, `int` or `bool`; a list or a map goes in `children`, as a new child table). Then add a migration: a new file in `electron/store/migrations/` (`NNN_name.ts`, the `ALTER TABLE` or `CREATE TABLE` SQL, with its CHECKs in the style of `001_initial.ts`) and an entry in the array in `migrations/index.ts`. Never edit a shipped migration. Add the field to a record in `tests/store/mappers.test.ts` so its round trip (record, rows, record, heal, deep equal) covers it.
6. Page: show it in `renderer/apps/projects/ProjectCard.tsx` (the one project card, in three sizes, also used by the Pinned slider (`PinnedSlider.tsx`) and on the dashboard; a large card's extra rows are in `ProjectCardDetails.tsx`, the table in `ProjectTable.tsx`; git, link and open-button pieces shared with the dossier are in `ProjectParts.tsx`), edit it in `ProjectDialog.tsx` (a `FormDialog` with `.form-grid`; fields take `error`) and `projectDraft.ts` (`ProjectDraft`, `draftFromView`, `draftPatch`), filter or search it in `projectsModel.ts` (`matchesQuery`, `passes`, facets, `ProjectFilters`; stored filters are healed in `filterState.ts`, so a new filter needs a line in `healViewState`).
7. Export and import need nothing: the bundle holds whole records and heals them.
8. Tests: `tests/projects/heal.test.ts` (defaults, limits, patch), `tests/store/mappers.test.ts` (the row round trip), then the page-side tests above.

Never add a field main would later open (a path, a command) that the patch can set.

## Site details and the dossier page

Site details are the `site` field of the record (`ProjectSite` in `shared/projects/record.ts`: client, hosting, launch date as `YYYY-MM-DD` or null, services, notes). Their limits are in `PROJECT_LIMITS`; the patch heals each key on its own (`patch.ts`). The edit form's Site section is `renderer/apps/projects/SiteFields.tsx`, and `projectDraft.ts` sends only the changed keys.

The dossier page is `renderer/apps/projects/dossier/`: `ProjectDossier.tsx` (the page and its file plate), `DossierCells.tsx` (one component per cell), `dossier.css`; its hazard band, barcode, registration marks, stamp and dot grid are the common `Graphics.tsx` (`renderer/styles/graphics.css`). The layout is `Mosaic` and `MosaicCell` (`renderer/components/common/Mosaic.tsx`, styles in `renderer/styles/mosaic.css`): a 12-column hairline grid (the gaps are the lines). Under 720px of container width each cell takes the full row unless it sets `narrowSpan={6}` (pair two halves so no hole is left); under 480px everything is one column.

To add a cell:

1. Write its pure parts in `dossier/dossierModel.ts` (what to show, what is empty) and a test in `tests/apps/dossierModel.test.ts`. Keep branching out of the component.
2. Add the component to `DossierCells.tsx` and place it in `ProjectDossier.tsx` as a `MosaicCell` with a `label` (kicker text) and `span` (columns, 12 wide by default); use `end` for a trailing control. Reuse `KeyValue`, `Button` and `EmptyState`. A new cell or card piece also gets a pattern sheet or an edit to the existing one in the styleguide.
3. Colours and sizes come from tokens only; no hover motion.

## Add a launcher (editor or terminal)

`shared/launchers.ts`: add an entry to `EDITOR_TABLE` or `TERMINAL_TABLE`: `id`, `label`, and for each platform a builder. `run("cmd", ...before)` gives `cmd ...before <dir>`; write a function for flags such as `--working-directory=<dir>`. The folder is always its own argv element. Add the id to the expected lists in `tests/projects/launchers.test.ts`. Nothing else changes: the Settings pickers on General (`LauncherField.tsx`, `projectsSettingsModel.ts`), detection (`which`) and validation (`isEditorId`, `isTerminalId`) read the table. Notes:

- Detection looks the command up on `PATH` (absolute entries only). A program that is an app bundle or a Flatpak is not found by name.
- macOS entries use `open -a <App>` and are untested; Windows entries are untested, and a `.cmd` shim such as `code.cmd` probably cannot be started with `shell: false` (`launch.ts` explains why this is left).
- Do not add an entry whose command could be a path or contain a separator; `resolveOnPath` refuses those.

## Add a project marker or a stack id

Marker (what makes a folder a project): `PROJECT_MARKERS` in `electron/features/projectScanCore.ts` (exact file names; `isMarkerName` also matches `.sln` and `.csproj` by pattern). Tests: `isProjectDir` in `tests/main/projectScanCore.test.ts`. Remember that the walk stops at the first marker folder, so a marker that appears in many non-project folders hides projects nested below them. Folders never descended into: `SKIP_DIRS` and any name starting with `.` (`shouldDescend`). Depth: `MAX_DEPTH` (4).

Stack id: add a rule to `STACK_RULES` (`file` tests a file name; `dep` lists `package.json` dependency names), in the order you want ids shown. Add a display name to `STACK_LABELS` in `renderer/apps/projects/cardModel.ts` (an unknown id is shown as is). Stack ids are at most 32 characters and 24 per project (`PROJECT_LIMITS`). Tests: `detectStack` in `tests/main/projectScanCore.test.ts`. The name is always the folder name; the description is read from `package.json` only (`detectMeta`), as are dependencies for stack ids.

An existing project gets a new stack id on the next scan or refresh.

## Change the git allowlist

`ALLOWED` in `electron/features/gitInfoCore.ts` is the list of config keys a repository may have for git to run in it: `plain` keys have no subsection (`core.filemode`), `sub` keys have one (`remote.origin.url`). If a repository's `.git/config` has any key not listed, git is not run there: branch and remote come from `.git/HEAD` and `.git/config`, and last commit and uncommitted changes stay empty. To allow a key, it must be plain data that cannot name a program or load another file: not `core.fsmonitor`, `core.sshCommand`, `core.pager`, `include.*`, `includeIf.*`, `filter.*`, `diff.*.textconv`, `alias.*`, `extensions.*`, `gpg.*` and similar. Values are checked too (`plainConfigValues`: format version 0, no `!` submodule update, no `<helper>::<address>` URLs); extend that function if the new key's value can carry a command. Tests: `isPlainConfigText and isPlainRepoConfig` in `tests/main/gitInfoCore.test.ts` (add the key as allowed and a hostile variant as refused). `core.hookspath` and `branch.<name>.github-pr-base-branch` are on the list on purpose: every call overrides hooks with `-c core.hooksPath=/dev/null`, and the gh CLI writes the other as plain data. Git is also pinned to the checked folder (`--git-dir`, `--work-tree`, a ceiling directory, `.git/HEAD`, `objects/` and `refs/` must exist, inherited `GIT_*` variables stripped in `gitInfo.ts`), so an incomplete `.git` cannot make git read a parent repository's config. The log line "not running git in a project folder: ..." names the first keys that failed.

The fixed arguments git runs with are `SAFE_ARGS` in `electron/features/gitInfo.ts`.

## Serials

Every project has a serial such as `DT-0023`: a code from its category and a number.

- The number (`serialNo`, 1 to 9999) is one count for the whole collection. The store assigns it in the collection's `finalize` pass (`assignSerials` in `shared/projects/serial.ts`), in creation order (`createdAt`, then list index). It is kept through rescans, edits, category changes and remove and restore; a hidden tombstone keeps its number, so a number is never reused. It is never in a patch, so the page cannot set it.
- The code follows the project's current category. `autoCode`: two words give their first letters, one word its first two letters (a one-letter word is padded with X), the words `project` and `projects` are dropped (`projects` alone gives `PR`), and no category gives `XX`.
- An owner override is a `categoryCodes` setting, keyed by `categoryKey` (trimmed, lower case, accents stripped), 2 or 3 characters from `A-Z` and `0-9`. Settings > Projects > Serial codes edits it: `renderer/settings/SerialCodesField.tsx` renders it, and the rows, draft and validation are in `serialCodesModel.ts`. Codes that two categories share are flagged there.
- Main builds the view's `serial` (`toProjectView` with `categoryCode` as the prefix). When the codes change, main re-pushes `projects:changed`. The page shows the serial with `SerialTag` (the card in every size, the table and the dossier), and `projects:copy-serial` copies it. Search matches the serial and the bare number.
- Where to change: the rules in `shared/projects/serial.ts`, the settings block in `renderer/settings/`. Tests: `tests/projects/serial.test.ts` and `tests/settings/serialCodesModel.test.ts`.

## Checklist

- [ ] `pnpm typecheck && pnpm test` exit 0
- [ ] a seeded profile (legacy `projects.json`, `CLAUDE.md`, "Verifying without a person") still imports, and a record without the new field heals to the default; `pnpm test:e2e` passes where Xephyr is available
- [ ] no view, push or error message contains an absolute path

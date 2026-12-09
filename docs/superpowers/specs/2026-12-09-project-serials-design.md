# Project serial numbers — design

Date: 2026-12-09. Status: approved.

## Context

The owner wants every project to carry a short serial such as `DT-0023`. It serves as a quick reference ("which one was that? FR-0031") and fits the app's industrial, intelligence-agency look: hazard bands, file plates, stamps. Today only the **large** card has an ID-like element, a 56 px decorative `Barcode` (`renderer/apps/projects/ProjectCard.tsx:76`). The dossier shows a hex `PO-1A2B-3C4D-5E6F` from `fileSerial(id)` (`renderer/components/common/graphicsModel.ts`). Neither is something you can say aloud or search for.

Decisions made with the owner:
- **Number:** one global count, 4 digits, zero-padded. It is assigned once and never reused, and it survives rescans, edits, remove/restore and category changes.
- **Letters:** they follow the project's *current* category. They are derived automatically from the category name, and the owner can override them per category in Settings.
- **Placement:** all three card sizes (replacing the barcode on large cards), the dossier (replacing the hex serial), a table column, search, and click to copy.
- **Approach:** the store assigns the number. Main builds the full string into the view.
- **Look:** an "inventory tag". The letters sit on a solid accent block and the digits in IBM Plex Mono on an outlined block, like an asset tag riveted to equipment.

## Design

### Serial rules: `shared/projects/serial.ts` (new, pure, tested)
- `SERIAL_MAX = 9999`; `formatSerial(prefix, n)` gives `` `${prefix}-${String(n).padStart(4, "0")}` ``.
- `autoCode(category)`:
  - Split on non-alphanumerics and on camelCase. Drop the generic words `project` and `projects`.
  - Two or more words: the first letter of each of the first two words (`desktop-app-projects` gives `DA`, `AI-harness-projects` gives `AH`, `Claude-Tools` gives `CT`).
  - One word: its first two letters (`freelancer` gives `FR`, `Clients` gives `CL`).
  - Upper case; accents stripped with NFD.
  - Uncategorised, or a name with no letters, gives `XX` (my call: it reads as redacted, which suits the look).
- `categoryKey(category)`: trimmed and lower-cased, accents stripped. This is the key for overrides.
- `categoryCode(category, codes)`: the override if one is set, else `autoCode`.
- `isCategoryCode(x)`: 2 or 3 characters `A-Z0-9` (my call: the owner said "2, maybe more or less"; 3 leaves room to fix collisions).
- `healCategoryCodes(x)`: a map of at most 200 entries, each key from `categoryKey` (at most 48 characters), each value passing `isCategoryCode`; bad entries are dropped.
- `assignSerials(records)`: a collection-wide pass.
  - A valid `serialNo` (an integer from 1 to `SERIAL_MAX`) is kept the first time it appears; a duplicate later in the list becomes null.
  - Nulls get `max + 1, max + 2, …` in `(createdAt, list index)` order, so the result is deterministic.
  - Hidden tombstones keep their numbers, so a number is never reused (records are only really deleted by reset or import).
  - Returns the same array when nothing changed.
- `codeCollisions(categories, codes)`: the codes that two or more categories share. Settings shows these as a warning.

### Record, store, migration
- `ProjectFields.serialNo: number | null` in `shared/projects/record.ts`; `healProject` keeps a valid integer, else null. `healProjectPatch` never accepts it: the page cannot set it.
- **Generic hook:** an optional `finalize?(items)` on `CollectionSpec` (`shared/collections/base.ts`). `createCollection` (`electron/store/collectionCore.ts`) runs it in `healItems` (load, `replaceAll`, and the legacy import's read) and in `commit` before the write. `projectSpec.finalize = assignSerials`. This covers every create path: scan merge, Add folder, restore, import and the legacy import, with no caller changes.
- **Migration** `electron/store/migrations/004_project_serials.ts`, added to `MIGRATIONS`:
  - `ALTER TABLE projects ADD COLUMN serial INTEGER CHECK (serial IS NULL OR serial BETWEEN 1 AND 9999);`
  - Backfill with `ROW_NUMBER() OVER (ORDER BY created_at, position)`.
  - A plain (non-unique) index. `assignSerials` owns uniqueness, because sqlIo row diffs during an import could trip a UNIQUE index in the middle of a transaction.
- Mapper: `{ column: "serial", path: "serialNo", type: "int" }` in `electron/store/mappers/projects.ts`.
- Export/import: the field travels inside the records; an old export without it gets numbers on import through `finalize`.

### View and settings
- `ProjectView` gains `serialNo: number` and `serial: string` (`DT-0023`). `toProjectView` takes an injected `serialPrefix(category)`, the same way it takes `displayPath`; main passes `(c) => categoryCode(c, getSettings().categoryCodes)`.
- Settings key `categoryCodes: Record<string, string>` (default `{}`) in `shared/settings.ts`, healed by `healCategoryCodes`. No version bump: an old file heals to the default.
- `electron/features/projects.ts` re-emits `projects:changed` when `categoryCodes` changes, so every card updates.
- New IPC `projects:copy-serial(id)` (`shared/ipc/projects.ts` and `electron/ipc/projects.ts`, `v.recordId`). Main writes the view's serial to the clipboard, following `copyPath`. The session grants only `fullscreen`, so the page cannot use `navigator.clipboard`.

### UI
- **`SerialTag`**, a new common component (`renderer/components/common/SerialTag.tsx` with styles in `renderer/styles/graphics.css`). It is used by the card, table and dossier (three uses, so it goes in common) and needs a styleguide entry (`entries/components/SerialTag.tsx`, required by `styleguideCoverage.test.ts`).
  - Markup: `<button class="serial-tag">` holding `<span class="serial-tag-code">DT</span><span class="serial-tag-no">0023</span>`. An `onCopy` prop makes it a button; without one it is a plain `<span>`. Sizes `sm` and `md`.
  - Code block: `--accent` fill, `--accent-ink` text, `--font-mono` 600, slight tracking.
  - Number block: a 1 px `--line` outline, `--surface` fill, `--font-mono` 500 with `tabular-nums`.
  - 2 px radius on the outer corners only, and no gap between the two blocks, so they read as one riveted tag.
  - Focus ring on the button. Hover: the number block's border takes `--accent`; no motion.
  - `title` "Copy serial DT-0023"; `aria-label` "Serial DT-0023, copy".
  - Tokens only.
- **ProjectCard**: the tag sits in `CardHeader end`, before the `StatusDot`, on every size. On large cards it replaces the `Barcode` and the `.projects-card-barcode` CSS goes. Clicking it calls `a.copySerial(p.id)`, with the toast "Serial copied" (`useProjectActions.ts`, beside `copyPath`).
- **ProjectTable**: a Serial column (the first data column after status), `sm` tag.
- **Dossier**: the "Serial" cell keeps its `Barcode` and shows the `md` `SerialTag` in place of `fileSerial`. The hazard band reads "File DT-0023". `fileSerial` stays: the dashboard and Resources plates still use it.
- **Search**: `matchesQuery` adds `p.serial` and the bare number (`0023`) to the haystack, so `dt-0023`, `DT-0023` and `0023` all find the project.
- **Settings > Projects**: a "Serial codes" block. Each category in use gets a row: the category name, its auto code (muted), and a short `TextField` override (blank means auto, upper-cased on save; the field's `error` prop shows an invalid entry). A collision warning names the categories that share a code. The pure part, `renderer/settings/serialCodesModel.ts` (rows from the views and codes, the draft, validation), is tested. If `ProjectsSection.tsx` would pass about 300 lines, the block goes in its own `SerialCodesSection.tsx`.

### Non-goals
- No editing a single project's number.
- No serials on tasks or services.
- No sort by serial.
- The dashboard and Resources plate serials stay as they are.

## Approaches

- **Store assigns (picked).** An optional `finalize` pass on the collection spec numbers every record without a serial whenever the collection loads or saves; one rule in one place covers scan, Add folder, restore, import and the legacy import. Main builds the full `DT-0023` into the view.
- **Callers assign (rejected).** The scan merge and Add folder each pick the next number. Smaller store change, but every future create path must remember it, and import needs its own fix-up.
- **Derived from order, not stored (rejected).** No migration, but numbers shift after an import or reset and are not "assigned once".

## As built

What differs from the design, as built:
- `toProjectView` takes a required `serialPrefix` argument (the category's code); main passes `categoryCode(c, getSettings().categoryCodes)`.
- A null `serialNo` is shown as `<code>-0000` (the view uses `serialNo ?? 0`), not as a blank.
- `autoCode` pads a one-character word with X (`A` gives `AX`). When only `project` or `projects` remain after the drop, those words are used after all, so `projects` gives `PR`.
- `assignSerials` leaves a record null when the next number would pass 9999, and does not break or throw.
- Main's `copySerial` builds the view and copies its `serial`, so the clipboard text is always the same string the page shows.
- The large card's barcode is gone (the serial tag sits in the card header on every size). The dossier keeps its barcode in the Serial cell, and its hazard band reads `File DT-0023`. `fileSerial` stays for the dashboard and Resources plates.
- The table's Serial column is the second column, after the status column.
- Settings > Projects has the Serial codes block as designed: `SerialCodesField.tsx` renders it inside `ProjectsSection.tsx` (not a separate section file), and `serialCodesModel.ts` holds the rows, the draft and the validation. Codes that two categories share are shown as a warning under the rows.
- The search matches the serial and the bare number padded to four digits (`0023`).
- Uncategorised projects always use `XX`: the override key for "" is empty, which `healCategoryCodes` drops, so the Settings row shows "Automatic" instead of a field.
- Each Settings row previews the code as a `SerialTag` (`CL-0000`); an override equal to the automatic code is removed rather than stored.

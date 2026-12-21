# Plugin System and Feature Flags Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Plugins (a folder with a manifest, data contributions and optional page code) and a feature registry for the app's own features, with a theme pack as the first plugin.

**Architecture:** Main owns plugins: it scans `<userData>/plugins/`, heals each manifest, keeps enabled state in SQLite, and hands the page views and validated theme colours. The page keeps one contribution registry (built-in apps filtered by features, then plugin screens) and, with Restricted mode off, imports a code plugin's `main.js` from a second host of the app scheme and calls `activate(ctx)`. Features are one typed list in `shared/features.ts` with one decision function.

**Tech Stack:** Electron 45, React 19, TypeScript strict, `node:sqlite`, `node:crypto`, vitest, Playwright. No new runtime dependency.

**Spec:** `docs/superpowers/specs/2026-12-21-plugin-system-design.md`. Read it with this plan; where they differ on a name or signature, this plan wins, and where they differ on behaviour, the spec wins.

## Global Constraints

- Every rule in `CLAUDE.md` applies: tokens only, Pixelarticons only, common components first, files under about 300 lines, pure logic in a tested sibling module, `shared/` imports neither `electron` nor React, `electron/` never imports `renderer/`.
- No channel takes a path, a URL or a command. Plugin channels take a plugin id (`v.pluginId`), a boolean, a JSON value, or nothing.
- No new runtime dependency.
- Plugin id: `^[a-z][a-z0-9-]{1,31}$`. Theme local id: `^[a-z][a-z0-9-]{0,31}$`. Theme reference: a built-in id (`kojima`) or `<pluginId>.<themeId>`.
- Limits: 50 plugins, 12 themes per plugin, `manifest.json` 256 KB, `main.js` 2 MB, `styles.css` 512 KB, plugin data 1 MB, name 60, description 300, author 80, error text 500 characters.
- Only `manifest.json`, `main.js` and `styles.css` are ever read from or copied into a plugin folder. Regular files only, no symlinks.
- Restricted mode is `meta.plugins_restricted`, on unless the stored value is `"0"`. It is not a settings key.
- A feature that is off is hidden and idle. No table, handler or migration depends on a feature.
- Community downloads: host `raw.githubusercontent.com` only, `net.fetch` with `redirect: "error"`, `credentials: "omit"`, 15 s timeout, `readCapped`.
- App version becomes `0.13.0` in `package.json`. Plugin API version is `1`. Manifest version is `1`.
- Copy is sentence case and owner-readable. Errors say what happened and what to do.
- Commits: `[plugin-system-and-feature-flags] <Area>: <subject>`, each passing `pnpm typecheck && pnpm test`. Workers do not commit; the coordinator commits after each wave.
- Workers run only their own test files (`pnpm exec vitest run tests/<file>`); other agents edit the tree at the same time, so the full gates are the coordinator's.

## Review Focus

1. A hostile or broken plugin folder (a 10 MB manifest, a symlinked `manifest.json`, wrong types, an `id` that differs from the folder name, a folder named `..x`): the scan lists it as damaged with a reason, or skips it, and never throws.
2. The stored theme names a plugin that is removed, disabled or skipped by safe mode: the default theme is used at once, the window colour matches, the stored choice is kept and returns with the plugin.
3. A feature is switched off while its screen is open, or a deep link names it: the first screen shows; switching `resources` off also switches News and Usage meters off without changing their stored overrides.
4. A plugin whose `activate` throws, rejects, never resolves, or registers things and then throws: everything it registered is undone, it is disabled with its error, the next plugin still activates; an app killed mid-activation disables that plugin at the next start.
5. A community install that fails part-way (a wrong hash, a size over the cap, a manifest whose id or version differs from the list, the network dropping after the first file): nothing is installed and the version already installed is untouched.

Each of these has a test in the task that owns the code (named in that task).

## Shared contract

Every area imports these. A task that needs a change here says so in its report instead of changing it alone.

```ts
// shared/theme/tokens.ts   (moved from renderer/theme/tokenList.ts; all its exports unchanged)
// shared/theme/color.ts    (moved from renderer/theme/color.ts; all its exports unchanged)
// shared/theme/contrastRules.ts (moved from renderer/theme/contrastRules.ts; exports unchanged)
export type BaseToken = (typeof BASE_TOKENS)[number];
export type ThemePalette = Record<BaseToken, string>;          // 13 tokens, "#rrggbb" lower case

// shared/theme.ts
export type BuiltinThemeId = (typeof THEMES)[number]["id"];     // was ThemeId
export type ThemeRef = string;                                  // "kojima" | "theme-pack.solarized"
export const THEME_REF: RegExp;                                 // ^[a-z][a-z0-9-]{0,31}(\.[a-z][a-z0-9-]{0,31})?$
export const isThemeRef: (x: unknown) => x is ThemeRef;
export const isBuiltinTheme: (x: unknown) => x is BuiltinThemeId;   // was isThemeId
export interface ThemeEntry { ref: ThemeRef; name: string; builtin: boolean;
  modes: Partial<Record<ResolvedMode, readonly Contrast[]>> }   // which variants really exist
export const BUILTIN_THEME_ENTRIES: readonly ThemeEntry[];
export function resolveVariant(s: VariantSettings, systemDark: boolean, available?: readonly ThemeEntry[]):
  { theme: ThemeRef; mode: ResolvedMode; contrast: Contrast };  // unavailable theme -> default theme; missing contrast -> the one that exists
export function variantOptions(mode: ResolvedMode, available: readonly ThemeEntry[], stored?: string): { value: string; label: string }[];

// shared/plugins/manifest.ts
export const PLUGIN_ID: RegExp; export const THEME_LOCAL_ID: RegExp;
export const RESERVED_PLUGIN_IDS: readonly string[];            // shell go settings home app plugins features + built-in and dev app ids
export const PLUGIN_LIMITS: { plugins: 50; themes: 12; manifestBytes: 262144; mainBytes: 2097152; stylesBytes: 524288;
  dataBytes: 1048576; name: 60; description: 300; author: 80; errorText: 500 };
export const PLUGIN_FILES: { manifest: "manifest.json"; renderer: "main.js"; styles: "styles.css" };
export const MANIFEST_VERSION = 1; export const PLUGIN_API_VERSION = 1;
export type PluginKind = "data" | "code";
export type PluginState = "ok" | "damaged" | "needs-app" | "needs-api";
export interface PluginManifest { manifestVersion: number; id: string; name: string; version: string; minAppVersion: string;
  description: string; author: string; authorUrl: string | null; apiVersion: number | null;
  renderer: boolean;      // has the "main.js" entry: a code plugin
  hasMainPart: boolean;   // the reserved Node-side `main` field is present
  themes: PluginThemeDef[] }
export function healManifest(raw: unknown): { ok: true; manifest: PluginManifest } | { ok: false; reason: string };
export function isPluginId(x: unknown): x is string;
export const pluginKind: (m: PluginManifest) => PluginKind;
export function compatibility(m: PluginManifest, appVersion: string): { state: PluginState; reason: string };  // "" reason when ok

// shared/plugins/themes.ts
export interface PluginThemeDef { id: string; name: string;
  variants: Partial<Record<ResolvedMode, Partial<Record<Contrast, ThemePalette>>>> }   // only valid variants; at least one
export function healThemeDef(raw: unknown): PluginThemeDef | null;
export interface PluginThemeView { ref: ThemeRef; pluginId: string; name: string; variants: PluginThemeDef["variants"]; warnings: number }
export const themeRef: (pluginId: string, themeId: string) => ThemeRef;
export function toThemeEntry(t: PluginThemeView): ThemeEntry;
export function paletteFor(t: Pick<PluginThemeView, "variants">, mode: ResolvedMode, contrast: Contrast): ThemePalette | null;  // soft<->hard fallback inside a mode
export function contrastWarnings(def: PluginThemeDef): number;       // failed CONTRAST_RULES over every variant
export function themeRule(ref: ThemeRef, mode: ResolvedMode, contrast: Contrast, p: ThemePalette): string;  // one rule, built-in selector shape
export function themeCss(themes: readonly PluginThemeView[]): string;   // every variant incl. fallbacks, for the page's <style>

// shared/plugins/view.ts
export interface PluginView { id: string; name: string; version: string; author: string; description: string;
  kind: PluginKind; enabled: boolean; source: "folder" | "community"; state: PluginState; reason: string; lastError: string;
  themes: { ref: ThemeRef; name: string; warnings: number }[]; hasAuthorUrl: boolean; hasMainPart: boolean }
export interface PluginsState { restricted: boolean; safeMode: boolean }
export interface CommunityPluginView { id: string; name: string; author: string; description: string; version: string;
  kind: PluginKind; state: "ok" | "needs-app"; reason: string; installedVersion: string | null; update: boolean }
export type ActivationReport = "start" | "ok" | "failed";

// shared/plugins/registry.ts   (the community list)
export const PLUGIN_HOSTS: readonly ["raw.githubusercontent.com"];
export const REGISTRY_URL: string;   // https://raw.githubusercontent.com/areimel/project-ops/main/plugins/registry.json
export interface RegistryEntry { id: string; name: string; author: string; description: string; version: string;
  minAppVersion: string; kind: PluginKind; files: { name: string; size: number; sha256: string }[] }
export function parseRegistry(raw: unknown): RegistryEntry[];        // invalid entries dropped; file names must be PLUGIN_FILES values
export function registryFileUrl(id: string, name: string): string;
export function isPluginUrl(url: string): boolean;                   // host allowlist check

// shared/features.ts
export type FeatureStage = "stable" | "experimental";
export interface FeatureDef { id: string; name: string; description: string; stage: FeatureStage; default: boolean;
  dependsOn: readonly string[]; owner?: string; removeBy?: string }
export const FEATURES: readonly FeatureDef[];   // tasks, resources, news, usage, community-plugins
export type FeatureId = "tasks" | "resources" | "news" | "usage" | "community-plugins";
export type FeatureOverrides = Record<string, boolean>;
export function isFeatureOn(id: FeatureId, overrides: FeatureOverrides): boolean;
export function healFeatures(raw: unknown): FeatureOverrides;        // known ids with boolean values only
export function featureRows(overrides: FeatureOverrides): { def: FeatureDef; on: boolean; value: boolean; blockedBy: string | null }[];

// shared/settings.ts
// Settings.lightTheme / darkTheme: ThemeRef (healed with isThemeRef). New key: features: FeatureOverrides (default {}).

// shared/ipc/plugins.ts   (part "plugins", merged in shared/ipc/index.ts)
"plugins:list": invoke<[], PluginView[]>
"plugins:themes": invoke<[], PluginThemeView[]>              // enabled, compatible plugins only; [] in safe mode
"plugins:state": invoke<[], PluginsState>
"plugins:set-restricted": invoke<[boolean], PluginsState>    // off asks in main first; returns the state in force
"plugins:set-enabled": invoke<[string, boolean], void>       // enabling a code plugin asks in main first
"plugins:install-folder": invoke<[], { id: string; name: string } | null>   // null = dialog cancelled
"plugins:remove": invoke<[string], void>
"plugins:open-folder": invoke<[], void>
"plugins:open-author": invoke<[string], void>
"plugins:data-get": invoke<[string], unknown>                // null when nothing saved
"plugins:data-set": invoke<[string, unknown], void>
"plugins:activation": invoke<[string, ActivationReport, string], void>   // message "" unless failed
"plugins:community": invoke<[], CommunityPluginView[]>       // refused while community-plugins is off
"plugins:community-install": invoke<[string], void>          // install or update
"plugins:changed": event<null>

// electron/features/plugins/plugins.ts   (what the handlers and the rest of main call)
export function initPlugins(): void;                          // scan, activation-guard sweep; after the db is open
export function isSafeMode(): boolean;
export function availableThemes(): readonly ThemeEntry[];     // built-in + enabled plugin themes, for window.ts and settings
export function startupPalette(ref: ThemeRef, mode: ResolvedMode, contrast: Contrast): ThemePalette | null;  // one bounded manifest read, before the scan
export function servableFile(id: string, file: string): string | null;   // real path when this plugin's file may be served now

// renderer
// renderer/apps/types.ts: AppDefinition gains `feature?: FeatureId`, `plugin?: string`, and
//   `component: LazyExoticComponent<ComponentType> | ComponentType`; `commands` items may carry `run?: () => void` for plugin screens.
// renderer/hooks/useFeatures.ts: useFeature(id: FeatureId): boolean; useFeatureOverrides(): [FeatureOverrides, (id, on) => void]
// renderer/hooks/usePlugins.ts: usePlugins(): PluginView[]; usePluginThemes(): PluginThemeView[]; usePluginsState(): PluginsState; pluginsApi
// renderer/shell/registry/appRegistry.ts (store):
export function useApps(): AppDefinition[];                   // features applied, plugin screens added, dev apps last
export function getApps(): AppDefinition[];
export function registerPluginScreen(pluginId: string, def: PluginScreenDef): () => void;
export function registerPluginCommand(pluginId: string, def: PluginCommandDef): () => void;
export function registerSettingsSection(pluginId: string, def: { title: string; component: ComponentType }): () => void;
export function usePluginCommands(): PluginCommand[];         // global, palette only
export function usePluginSettingsSections(): { pluginId: string; title: string; component: ComponentType }[];
// renderer/shell/registry/registryModel.ts (pure): visibleApps(base, dev, featureOn, pluginScreens): AppDefinition[]
```

## Areas

The four areas below were broken into tasks by a lead each, against the contract above. Wave order is at the end.

## Contract amendments (these win over the Shared contract above and over any area section)

The leads found gaps and disagreed in a few places. The rulings:

1. **Theme references.** `THEME_REF` is `^[a-z][a-z0-9-]{1,31}\.[a-z][a-z0-9-]{0,31}$` (plugin references only) and `isThemeRef(x)` is `isBuiltinTheme(x) || THEME_REF.test(x)`. `shared/theme.ts` also exports `DEFAULT_THEME` and `windowBackground(v, palette | null)`. `parseThemeBlock` takes `theme: string`.
2. **`PluginView.installedAt: number`** (ms; changes on every install and update; 0 with no row). It is the stamp in the module address.
3. **`shared/csp.ts`** exports `PLUGIN_HOST`, `PLUGIN_ORIGIN` and `pluginFileUrl(id, file, stamp)`. The page builds every plugin address with `pluginFileUrl`; area D's `pluginModuleUrl` and `pluginStylesUrl` are not written.
4. **`electron/features/plugins/plugins.ts`** also exports `onPluginsChanged(cb): () => void` and `pluginThemePalette(ref, mode, contrast): ThemePalette | null` (from the last scan, soft/hard fallback applied, null when the theme is not available now). Task A8 owns both.
5. **The registry's shapes are area C's.** Every `register*` takes `owner: PluginOwner` (`{ id, name }`) first and returns `() => void`. `finishPluginActivation()` is the one "activation finished" call (area D's runner calls it once, in a `finally`, also when nothing activates); there is no `setPluginsSettled`. Dropped keys are read with `droppedKeysOf(pluginId)`. `PluginScreenDef.icon` is a `string`; the registry falls back to `"package"`, so area D writes no `screenIcon`.
6. **Error boundaries are area D's.** The context factory wraps every plugin component (the screen and each settings section) in `PluginBoundary` before it reaches the registry. Task C3 does not change `ErrorBoundary.tsx`, and task C8 renders a plugin settings section as a plain `<SettingsSection><s.component /></SettingsSection>`.
7. **`PluginHost`.** Task D1 creates `renderer/plugins/PluginHost.tsx` as `export function PluginHost(): null { return null; }`; task C3 renders `<PluginHost />` once inside `ShellProvider` in `AppShell.tsx`; task D3 fills it in.
8. **`renderer/hooks/usePlugins.ts`** also exports `usePluginThemesLoaded(): boolean` (false until the first `plugins:themes` answer).
9. **`initialTheme`** in `shared/ipc/bridge.ts` is `{ theme: ThemeRef; mode; contrast; tokens: ThemePalette | null }`.
10. **The spike is task A7's**, not a task of its own (area D's D2 is dropped; its notes on running under the dev server are in A7's brief). A7 reports which variant works before it builds the rest.
11. **Main's message boxes** use `buttons: [<confirm label>, "Cancel"]`, `defaultId: 1`, `cancelId: 1`. `APP_PLUGIN_FIXTURES=<dir>` reads `<dir>/registry.json` and `<dir>/<id>/<file>`, so the repository's `plugins/` folder is the fixture.
12. **`plugins:activation(id, "failed", message)`** makes main store the error, switch the plugin off, clear `starting` and push `plugins:changed`.
13. **Safe mode:** no manifest is read, so `plugins:list` and `plugins:themes` are `[]` and every write channel refuses.
14. **Tokyo Night.** The dark variants follow enkia's Tokyo Night (MIT); the light variants follow Tokyo Night Day from folke's `tokyonight.nvim` (Apache-2.0), which is what the owner picked. Both are credited, with both licences checked upstream. The theme is named "Tokyo Night".
15. **The theme pack's manifest** has neither `renderer` nor `apiVersion` (the spec's sample manifest shows every field, not this plugin's).
16. **`shared/settings.ts`** is edited twice, never at the same time: task C1 (wave 1a) adds the `features` key, task B1 (wave 1b) changes the theme keys.

## Area A: shared plugin modules and main

Area A owns `shared/plugins/`, the plugin tables, everything under `electron/features/plugins/`, the plugin IPC, the plugin host of the app scheme, the CSP change, the community list and reset. Shared rules for every task here:

- Main-side pure code lives in `*Core.ts` siblings that import neither `electron` nor `node:fs` (except `pluginFiles.ts`, which is fs-only, no electron, and is tested on a temp folder like `tests/main/appServe.test.ts`).
- Files that do I/O re-check `getWindow()` after every dialog or `await` before they touch the store (CLAUDE.md, Concurrency rules), and write the store directly after their last `await`.
- Every owner-facing error is `new Error(<text>)` with the texts given below; `handle` passes them through as they are.
- The plugins root is `join(app.getPath("userData"), "plugins")`, made with `mkdir({ recursive: true })` on first use, never in tests.

### Task A1: Move the colour modules to `shared/theme/`, version 0.13.0
**Model:** haiku **Depends on:** none **Wave:** 1 (runs alone at the start of wave 1; every other wave-1 task starts after it lands)
**Files:**
- Create: `shared/theme/tokens.ts` (content of `renderer/theme/tokenList.ts`), `shared/theme/color.ts` (of `renderer/theme/color.ts`), `shared/theme/contrastRules.ts` (of `renderer/theme/contrastRules.ts`, imports `./color` and `./tokens`)
- Delete: `renderer/theme/tokenList.ts`, `renderer/theme/color.ts`, `renderer/theme/contrastRules.ts` (no re-export left behind)
- Modify (import paths only): `renderer/apps/styleguide/PlateHeader.tsx:2`, `styleguideModel.ts:3`, `PaletteCard.tsx:1-2`, `FoundationParts.tsx:4`, `entries/foundations/type.tsx:1`, `spacing.tsx:1,10`, `colour.tsx:37` (the `exports` strings name the new paths), `renderer/theme/useTheme.ts:4`, `renderer/settings/themeTokens.ts:1`, `scripts/lib/themeCheckEntry.ts:5`, `scripts/theme-check.mjs:1` (comment), `package.json` (`"version": "0.13.0"`)
- Test: `tests/theme.test.ts:5-7`, `tests/color.test.ts:2` (import paths only)
**Interfaces:** Produces every existing export unchanged, plus in `shared/theme/tokens.ts`: `export type BaseToken = (typeof BASE_TOKENS)[number]; export type ThemePalette = Record<BaseToken, string>;`. In `contrastRules.ts`, `parseThemeBlock(css: string, theme: string, …)` takes `string` instead of `ThemeId` and the `ThemeId` import goes, so area B's rename of `ThemeId` cannot break this file. `Token` and `Palette` stay as aliases of `BaseToken` and `ThemePalette`.
- [ ] Do not add `shared/theme/index.ts`: `import … from "../shared/theme"` must keep resolving to `shared/theme.ts`.
- [ ] `grep -rn "renderer/theme/\(tokenList\|color\|contrastRules\)\|theme/tokenList\|from \"\./color\"" renderer scripts tests shared` returns nothing (the `.md` docs are area D's).
- [ ] `pnpm exec vitest run tests/theme.test.ts tests/color.test.ts tests/styleguideCoverage.test.ts`, then `pnpm typecheck` passes (this task is alone in the tree when it runs). `pnpm theme:check` still prints its report.

### Task A2: Migration `006_plugins` and the plugin store
**Model:** sonnet **Depends on:** A1 **Wave:** 1
**Files:** Create `electron/store/migrations/006_plugins.ts`, `electron/store/pluginsCore.ts`, `electron/store/plugins.ts`. Modify `electron/store/migrations/index.ts:6-10`. Test: create `tests/store/plugins.test.ts`; modify `tests/store/db.test.ts:10-13` (add `"plugins", "plugin_data"` to `TABLES`).
**Interfaces:** Produces (core takes a `DatabaseSync`; the thin `plugins.ts` wraps each with `getDb()` and skips writes when `isDbNewer()`, as `newsItems.ts` does, except that `setRestricted` and `setPluginEnabled` on a newer file throw `"Your data was saved by a newer version of Project Ops, so plugin changes cannot be saved. Update the app first."`):
```ts
export interface PluginRow { id: string; enabled: boolean; source: "folder" | "community"; version: string;
  installedAt: number; lastError: string; starting: boolean }
listPluginRowsIn(db): PluginRow[]                       // ORDER BY id
getPluginRowIn(db, id): PluginRow | null
upsertPluginRowIn(db, row: PluginRow): void             // INSERT … ON CONFLICT(id) DO UPDATE (keeps plugin_data)
patchPluginRowIn(db, id, patch: Partial<Omit<PluginRow, "id">>): boolean   // false when no row
deletePluginRowIn(db, id): void                         // plugin_data goes by ON DELETE CASCADE
getPluginDataIn(db, id): string | null; setPluginDataIn(db, id, json: string, now: number): void
isRestrictedIn(db): boolean                             // getMeta(db, "plugins_restricted") !== "0"
setRestrictedIn(db, on: boolean): void                  // setMeta "1" | "0"
clearPluginsIn(db): void                                // one transaction: DELETE both tables, DELETE meta key
```
Thin names: `listPluginRows`, `getPluginRow`, `upsertPluginRow`, `patchPluginRow`, `deletePluginRow`, `getPluginData`, `setPluginData`, `isRestricted`, `setRestricted`, `clearPlugins`.
- [ ] Failing tests on `:memory:` (`configure(db); migrate(db)` as in `tests/store/news.test.ts`):
```ts
it("migration 006 creates plugins and plugin_data", …)         // userVersion >= 6
it("restricted is on with no value, on with '1', off only with '0'", () => {
  expect(isRestrictedIn(db)).toBe(true); setRestrictedIn(db, false); expect(getMeta(db, "plugins_restricted")).toBe("0");
  setMeta(db, "plugins_restricted", "garbage"); expect(isRestrictedIn(db)).toBe(true); });
it("upsert keeps the plugin's data; delete takes it", …)
it("clearPlugins empties both tables and puts Restricted mode back on", …)
it("CHECKs refuse a bad source, enabled 2 and a 501-character last_error", …)  // expect(() => …).toThrow()
```
- [ ] Run `pnpm exec vitest run tests/store/plugins.test.ts tests/store/db.test.ts`: fails.
- [ ] SQL (`006_plugins.ts`, `PLUGINS: Migration = { version: 6, name: "plugins", sql }`):
```sql
CREATE TABLE plugins (
  id TEXT PRIMARY KEY CHECK (length(id) BETWEEN 2 AND 32),
  enabled INTEGER NOT NULL DEFAULT 0 CHECK (enabled IN (0, 1)),
  source TEXT NOT NULL DEFAULT 'folder' CHECK (source IN ('folder', 'community')),
  version TEXT NOT NULL DEFAULT '' CHECK (length(version) <= 64),
  installed_at INTEGER NOT NULL,
  last_error TEXT NOT NULL DEFAULT '' CHECK (length(last_error) <= 500),
  starting INTEGER NOT NULL DEFAULT 0 CHECK (starting IN (0, 1))
);
CREATE TABLE plugin_data (
  plugin_id TEXT PRIMARY KEY REFERENCES plugins(id) ON DELETE CASCADE,
  json TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
```
  The 1 MB cap is a byte count and is checked in code (`encodePluginData`, A5), not by a CHECK (SQLite's `length` counts characters).
- [ ] Re-run: passes.

### Task A3: `shared/plugins/` manifest, themes, views
**Model:** sonnet **Depends on:** A1; B's `shared/theme.ts` types task (same wave: use `import type` for `ThemeEntry` and `ThemeRef`, so vitest runs before B lands; the coordinator's typecheck runs after both) **Wave:** 1
**Files:** Create `shared/plugins/limits.ts`, `manifest.ts`, `themes.ts`, `view.ts`, `index.ts`. Test: create `tests/plugins/manifest.test.ts`, `tests/plugins/themes.test.ts`.
**Interfaces:** Produces exactly the Shared contract for `manifest.ts`, `themes.ts` and `view.ts`, plus `PluginView.installedAt: number` (see report). `limits.ts` holds `PLUGIN_ID`, `THEME_LOCAL_ID`, `RESERVED_PLUGIN_IDS`, `PLUGIN_LIMITS`, `PLUGIN_FILES`, `MANIFEST_VERSION`, `PLUGIN_API_VERSION`, `PluginKind`, `isPluginId`, and `fileCap(name: string): number | null` (`manifestBytes` / `mainBytes` / `stylesBytes`; null for any other name); `manifest.ts` re-exports them, so `manifest.ts` → `themes.ts` → `limits.ts` has no import cycle. `index.ts` re-exports all four files, plus `registry.ts` once A4 lands (A4 adds that line). Consumes `BASE_TOKENS`, `isHex`, `checkPalette` (A1), `MODES`, `CONTRASTS`, `ResolvedMode`, `Contrast` (current `shared/theme.ts`), `isVersion`, `compareVersions` (`shared/update.ts`), `healLink` (`shared/projects/record.ts`), `line`, `isObject` (`shared/collections/heal.ts`).
- [ ] Failing tests. Manifest (Review Focus 1, the parse half):
```ts
const good = { manifestVersion: 1, id: "theme-pack", name: "Theme pack", version: "1.0.0", minAppVersion: "0.13.0", contributes: { themes: [] } };
it("heals a minimal data plugin", () => expect(healManifest(good)).toMatchObject({ ok: true, manifest: { renderer: false, apiVersion: null, author: "", authorUrl: null, hasMainPart: false } }));
it("never throws, and names the problem", () => {
  for (const raw of [null, 7, "x", [], { ...good, id: 5 }, { ...good, version: "1.0" }, { ...good, name: "" }, { ...good, manifestVersion: "1" },
                     { ...good, id: "Shell" }, { ...good, id: "settings" }, { ...good, id: "tasks" }, { ...good, id: "..x" }, { ...good, id: "a" },
                     { ...good, renderer: "index.js", apiVersion: 1 }, { ...good, renderer: "main.js" } /* no apiVersion */]) {
    const r = healManifest(raw); expect(r.ok).toBe(false); if (!r.ok) expect(r.reason.length).toBeGreaterThan(0); } });
it("drops invalid optional fields", …)        // authorUrl "http://x" -> null; description 400 chars -> 300; apiVersion 1.5 on a data plugin -> null
it("`main` present sets hasMainPart; unknown contributes keys are ignored", …)
it("caps themes at 12 and drops a duplicate theme id", …)
it("compatibility", () => {
  expect(compatibility(m({ minAppVersion: "0.14.0" }), "0.13.0")).toEqual({ state: "needs-app", reason: "Needs Project Ops 0.14.0 or later." });
  expect(compatibility(m({ manifestVersion: 2 }), "0.13.0").state).toBe("needs-app");
  expect(compatibility(m({ renderer: true, apiVersion: 2 }), "0.13.0").state).toBe("needs-api");
  expect(compatibility(m({}), "0.13.0")).toEqual({ state: "ok", reason: "" }); });
it("reserved ids cover the built-in and dev app ids", () => { for (const id of ["dashboard", "projects", "tasks", "resources", "styleguide", "shell", "go", "settings", "home", "app", "plugins", "features"]) expect(isPluginId(id)).toBe(false); });
```
  Themes:
```ts
it("a variant with a missing or bad token is dropped; a theme with none is null", …)
it("values are stored lower case; keys beyond the 13 tokens are ignored", …)
it("paletteFor falls back soft<->hard inside a mode, never across modes", …)
it("toThemeEntry lists only the contrasts that exist", () => expect(toThemeEntry(view).modes).toEqual({ dark: ["hard"] }));
it("themeRule has the built-in selector shape", () => expect(parseThemeBlock(themeRule("theme-pack.x", "dark", "soft", p), "theme-pack.x", "dark", "soft")).toEqual(p));
it("themeRule refuses a ref or value that is not validated", () => { expect(() => themeRule('x"]{}', "dark", "hard", p)).toThrow(); expect(() => themeRule("a.b", "dark", "hard", { ...p, bg: "red;}" })).toThrow(); });
it("themeCss writes both contrasts of a mode that has one", …)   // 2 rules for a dark-hard-only theme
it("contrastWarnings counts failed CONTRAST_RULES over every variant", …)
```
- [ ] Run `pnpm exec vitest run tests/plugins/manifest.test.ts tests/plugins/themes.test.ts`: fails.
- [ ] Implement. Decisions:
  - Required fields: `manifestVersion` (integer ≥ 1), `id` (`isPluginId`), `name` (`line(…, 60)` non-empty), `version` and `minAppVersion` (`isVersion`). If one is wrong the result is `{ ok: false, reason }`, one sentence naming the field, such as `"The manifest's version must look like 1.2.3."`. Optional strings go through `line`, cut to `PLUGIN_LIMITS`. `renderer` absent means a data plugin; anything other than `"main.js"` is damaged. A code plugin with no integer `apiVersion` ≥ 1 is damaged. `contributes` that is not an object is treated as `{}`.
  - `compatibility` checks in this order: `manifestVersion > MANIFEST_VERSION` gives `"Made for a newer version of Project Ops."`, then `minAppVersion` above the app, then `apiVersion > PLUGIN_API_VERSION` gives `needs-api` with `"Needs a newer version of Project Ops (plugin API ${n})."`.
  - `themeRule`: the ref must match `^[a-z][a-z0-9-]{0,31}(\.[a-z][a-z0-9-]{0,31})?$`, and every value must match `^#[0-9a-f]{6}$`, or it throws. Tokens are written in `BASE_TOKENS` order as `:root[data-theme="R"][data-mode="M"][data-contrast="C"], [data-theme="R"][data-mode="M"][data-contrast="C"] { --bg: #…; … }`.
- [ ] Re-run: passes.

### Task A4: The community list module (`shared/plugins/registry.ts`) and its pure checks
**Model:** sonnet **Depends on:** A3 **Wave:** 2
**Files:** Create `shared/plugins/registry.ts`, `electron/features/plugins/communityCore.ts`. Modify `shared/plugins/index.ts` (one export line). Test: create `tests/plugins/registry.test.ts`, `tests/main/communityCore.test.ts`.
**Interfaces:** Produces the contract's `registry.ts`. `communityCore.ts`:
```ts
export function communityViews(list: RegistryEntry[], installed: ReadonlyMap<string, string /* version */>, appVersion: string): CommunityPluginView[];
export async function downloadAndCheck(entry: RegistryEntry, fetchFile: (name: string, maxBytes: number) => Promise<Buffer>):
  Promise<{ files: Map<string, Buffer>; manifest: PluginManifest }>;   // throws Error(owner text); fetches in list order, one at a time
export const COMMUNITY_LIST_MAX_BYTES = 524288;
```
- [ ] Failing tests (Review Focus 5, the verify half):
```ts
it("REGISTRY_URL is the main branch of the source repo", () => expect(REGISTRY_URL).toBe("https://raw.githubusercontent.com/areimel/project-ops/main/plugins/registry.json"));
it("isPluginUrl: that host and that path prefix only", …)  // refuses http:, user:pw@, :444, raw.githubusercontent.com.evil.com, /other/repo/…
it("registryFileUrl refuses a bad id or a name outside PLUGIN_FILES", () => expect(() => registryFileUrl("theme-pack", "../x")).toThrow());
it("parseRegistry drops bad entries and keeps good ones", …)  // version 2 list -> []; size 0 or over fileCap; sha256 not 64 hex; kind "code" without main.js; duplicate id (first kept); reserved id
it("downloadAndCheck: a wrong hash installs nothing", async () => await expect(downloadAndCheck(entry, fakeFetch({ "manifest.json": tampered }))).rejects.toThrow("does not match the community list"));
it("downloadAndCheck: a file larger than listed", …)       // fetchFile receives maxBytes === entry size; a longer buffer rejects
it("downloadAndCheck: the manifest's id or version differs from the list", …)
it("downloadAndCheck: the network drops after the first file", async () => { /* fetchFile rejects on its 2nd call */ await expect(…).rejects.toThrow(); });
it("communityViews marks needs-app, installedVersion and update", …)
```
- [ ] Run `pnpm exec vitest run tests/plugins/registry.test.ts tests/main/communityCore.test.ts`: fails.
- [ ] Implement. The owner and repository come from `brand.links.source`, the branch is `main`, and the paths are `plugins/registry.json` and `plugins/<id>/<name>`. `parseRegistry` needs `{ version: 1, plugins: [] }` and keeps at most 200 entries; an entry's `files` must hold `manifest.json`, and `main.js` exactly when `kind` is `code`. Hashing uses `createHash("sha256")` from `node:crypto`; `communityCore.ts` stays electron-free. Error texts: `"<name> does not match the community list, so nothing was installed."`, `"<name> is larger than the community list says, so nothing was installed."`, `"The downloaded plugin does not match the community list, so nothing was installed."`.
- [ ] Re-run: passes.

### Task A5: Pure plugin rules (scan verdicts, enable, activation, data, safe mode, startup palette)
**Model:** sonnet **Depends on:** A2, A3 **Wave:** 2
**Files:** Create `electron/features/plugins/pluginScanCore.ts`, `electron/features/plugins/pluginRulesCore.ts`. Test: create `tests/main/pluginScanCore.test.ts`, `tests/main/pluginRulesCore.test.ts`.
**Interfaces:**
```ts
// pluginScanCore.ts
export interface PluginEntry { id: string; manifest: PluginManifest | null; state: PluginState; reason: string; themes: PluginThemeView[] }
export function judgeEntry(folder: string, manifestText: string | null, appVersion: string): PluginEntry;   // never throws
export function reconcileRows(rows: readonly PluginRow[], entries: readonly PluginEntry[], now: number):
  { insert: PluginRow[]; remove: string[]; version: { id: string; version: string }[] };
export function toPluginView(entry: PluginEntry, row: PluginRow | undefined): PluginView;
export function activeThemes(entries, rows, safeMode: boolean): PluginThemeView[];  // enabled + state ok; [] in safe mode; by plugin id
export function canServe(entry: PluginEntry | undefined, row: PluginRow | undefined, o: { restricted: boolean; safeMode: boolean }, file: string): boolean;
// pluginRulesCore.ts
export function safeModeFrom(argv: readonly string[], env: Readonly<Record<string, string | undefined>>): boolean;  // "--safe-mode" or APP_SAFE_MODE === "1"
export type EnableStep = { kind: "refuse"; text: string } | { kind: "ask" } | { kind: "set" };
export function enableStep(entry: PluginEntry | undefined, on: boolean, o: { restricted: boolean; safeMode: boolean }): EnableStep;
export function activationPatch(row: PluginRow | undefined, report: ActivationReport, message: string): Partial<PluginRow> | null;
export const STARTING_TEXT = "This plugin did not finish starting last time, so it was switched off.";
export function sweepStarting(rows: readonly PluginRow[]): { id: string; patch: Partial<PluginRow> }[];
export function encodePluginData(value: unknown): string;   // throws Error(owner text)
export function startupPaletteFrom(ref: string, manifestText: string | null, row: PluginRow | undefined,
  o: { safeMode: boolean; appVersion: string }, mode: ResolvedMode, contrast: Contrast): ThemePalette | null;
```
- [ ] Failing tests (Review Focus 1, the verdict half):
```ts
it("null text (missing, over 256 KB, a symlink, not a file) is damaged", () => expect(judgeEntry("x-plugin", null, "0.13.0")).toMatchObject({ state: "damaged", reason: "manifest.json is missing, too large or not a regular file." }));
it("text that is not JSON is damaged", …)              // reason "manifest.json is not valid JSON."
it("wrong types are damaged with healManifest's reason", …)
it("an id that differs from the folder name is damaged", () => expect(judgeEntry("other", JSON.stringify(good), "0.13.0").reason).toBe('The manifest\'s id "theme-pack" does not match its folder name "other".'));
it("reconcile inserts a new folder disabled, removes a row with no folder, keeps a damaged folder's row", …)
it("canServe: only main.js and styles.css of an enabled, ok code plugin, with Restricted and safe mode off", …)  // 6 negative cases
it("enableStep", …)   // safe mode: refuse "Plugins are off for this run (safe mode). Restart without safe mode to change them."
                      // code + restricted: refuse "Turn Restricted mode off first: code plugins cannot run while it is on."
                      // code + off: ask; data: set; disable: set; damaged/needs-app: refuse "This plugin cannot be switched on: <reason>"
it("activationPatch: start sets starting; ok clears it and lastError; failed disables with the message cut to 500", …)
it("activationPatch ignores a plugin that is not enabled", …)
it("sweepStarting disables every row still starting with STARTING_TEXT", …)
it("encodePluginData refuses undefined, a function, a cycle, a BigInt and 1 MB + 1 byte", …)  // "This value cannot be saved: it is not JSON." / "This plugin's data is over 1 MB, so it was not saved."
it("startupPaletteFrom: null in safe mode, when disabled, for a built-in ref, for an unknown theme; the soft<->hard fallback otherwise", …)
```
- [ ] Run `pnpm exec vitest run tests/main/pluginScanCore.test.ts tests/main/pluginRulesCore.test.ts`: fails.
- [ ] Implement. A damaged entry's view has `name` = folder, `version` "", `kind` "data", `themes` [] and `enabled` from its row. `toPluginView` sets `hasAuthorUrl` = `authorUrl !== null`, `source` and `lastError` from the row, and `installedAt` from the row (0 without one). Themes carry `warnings = contrastWarnings(def)`. Byte size is `Buffer.byteLength(json, "utf8")`.
- [ ] Re-run: passes.

### Task A6: Plugin folder I/O: bounded reads, scan, staging then swap
**Model:** sonnet **Depends on:** A3 **Wave:** 2
**Files:** Create `electron/features/plugins/pluginFiles.ts`. Modify `electron/features/smallFile.ts` (add byte and sync readers; `readSmallFile` keeps its behaviour), `electron/features/httpBody.ts` (add `readCappedBytes`; `readCapped` becomes `(await readCappedBytes(…)).toString("utf8")`). Test: create `tests/main/pluginFiles.test.ts`.
**Interfaces:**
```ts
// smallFile.ts
export async function readSmallBytes(path: string, max: number): Promise<Buffer | null>;
export function readSmallFileSync(path: string, max: number): string | null;     // same rules, openSync/fstatSync/readSync
// httpBody.ts
export async function readCappedBytes(res: Response, signal: AbortSignal, maxBytes: number, tooLarge: () => Error): Promise<Buffer>;
// pluginFiles.ts (node:fs only)
export async function scanPluginsFolder(root: string): Promise<{ folder: string; manifestText: string | null }[]>;
export async function readPluginSource(dir: string, manifest: PluginManifest): Promise<Map<string, Buffer>>;  // throws Error(owner text)
export async function installFiles(root: string, id: string, files: ReadonlyMap<string, Buffer>, now: number,
  ops?: { rename?: typeof rename }): Promise<void>;
export async function removePluginFolder(root: string, id: string): Promise<void>;
```
- [ ] Failing tests on a `mkdtemp` folder (Review Focus 1, the disk half; Review Focus 5, the swap half):
```ts
it("scan never throws: a missing root is []", …)
it("scan skips dot-folders ('..x', '.staging-a-1'), symlinked folders, plain files and names that are not plugin ids", …)
it("scan returns null text for a symlinked manifest.json, a 10 MB manifest and a manifest that is a folder", …)
it("scan lists at most 50 folders, by name", …)
it("readPluginSource copies only the plan's names", …)        // manifest.json always; main.js and styles.css only when renderer; host.js and x.txt never
it("readPluginSource refuses a code plugin with no main.js", …)  // "main.js is missing, too large or not a regular file."
it("installFiles swaps in the new folder and leaves no staging or old folder", …)
it("installFiles that fails on the swap leaves the installed version byte-identical", async () => {
  const rename = vi.fn().mockImplementationOnce(realRename).mockRejectedValueOnce(new Error("EIO"));
  await expect(installFiles(root, "p-one", next, 2, { rename })).rejects.toThrow();
  expect(readFileSync(join(root, "p-one", "manifest.json"), "utf8")).toBe(oldText); expect(readdirSync(root)).toEqual(["p-one"]); });
it("installFiles refuses a name outside PLUGIN_FILES before writing anything", …)
it("removePluginFolder deletes the link, not its target, when the folder is a symlink", …)
```
- [ ] Run `pnpm exec vitest run tests/main/pluginFiles.test.ts`: fails.
- [ ] Implement. The staging folder is `<root>/.staging-<id>-<now>` (files written with flag `"wx"`). The swap is: rename the old folder to `<root>/.old-<id>-<now>`, rename staging to `<root>/<id>`, then `rm` the old one with `{ recursive: true, force: true }`. On any failure, rename the old folder back if it moved, remove staging, then rethrow. `scanPluginsFolder` also deletes `.staging-*` and `.old-*` folders left by a crash, and logs nothing (it has no logger import). Each file is read with `readSmallBytes(path, fileCap(name))`.
- [ ] Re-run: passes. `pnpm exec vitest run tests/main` still passes (httpBody users).

### Task A7: The plugin host of the app scheme and the CSP
**Model:** sonnet **Depends on:** A3 **Wave:** 2 (the spike step comes first)
**Files:** Create `electron/features/pluginServe.ts`. Modify `shared/csp.ts`, `electron/features/appProtocol.ts:7,11-18`, `electron/main.ts:73`. Test: modify `tests/main/csp.test.ts`; create `tests/main/pluginServe.test.ts`.
**Interfaces:**
```ts
// shared/csp.ts
export const PLUGIN_HOST = "plugins"; export const PLUGIN_ORIGIN = `${appScheme}://${PLUGIN_HOST}`;
export const pluginFileUrl = (id: string, file: "main.js" | "styles.css", stamp: number): string;  // `${PLUGIN_ORIGIN}/${id}/${file}?v=${stamp}`
// pluginServe.ts (no electron)
export async function servePlugin(rawUrl: string, method: string, pageOrigin: string,
  servable: (id: string, file: string) => string | null): Promise<Response>;
// appProtocol.ts
export const APP_SCHEME_ENTRY = { scheme: appScheme, privileges: { standard: true, secure: true, corsEnabled: true } };
export function registerAppProtocol(o: { devOrigin: string | null; servable: (id: string, file: string) => string | null }): void;
```
- [ ] **Spike** (before the tests): with a hand-made `<profile>/plugins/hello/main.js` and `servable` temporarily returning it, check through `node scripts/capture.mjs --eval 'import("project-ops-app://plugins/hello/main.js?v=1").then(m => typeof m.activate)'` on the built app, and then under `pnpm dev`, that the result is `"function"`. If either fails, stop and report it to the coordinator: the spec's fallback (`project-ops-app://renderer/@plugins/…`) changes the contract.
- [ ] Failing tests:
```ts
it("script-src and style-src add the plugin origin, packaged and dev; nothing else changes", () => {
  expect(d["script-src"]).toBe(`'self' ${PLUGIN_ORIGIN}`); expect(d["style-src"]).toBe(`'self' 'unsafe-inline' ${PLUGIN_ORIGIN}`);
  expect(d["connect-src"]).toBe("'none'"); expect(dev["script-src"]).toBe(`'self' 'unsafe-inline' ${PLUGIN_ORIGIN}`); });
// the existing `not.toMatch(/https?:|\*/)` stays
it("servePlugin answers /<id>/main.js with type, nosniff, no-store and the page origin", async () => {
  const r = await servePlugin(`${PLUGIN_ORIGIN}/p-one/main.js?v=3`, "GET", APP_ORIGIN, () => file);
  expect(r.headers.get("Access-Control-Allow-Origin")).toBe(APP_ORIGIN); expect(r.headers.get("Cache-Control")).toBe("no-store");
  expect(r.headers.get("Content-Type")).toBe("text/javascript; charset=utf-8"); expect(r.headers.get("X-Content-Type-Options")).toBe("nosniff"); });
it("404 for another host, a deeper path, '..', a third file name, servable null, a symlink and a file over its cap", …)
it("405 for POST", …)
```
- [ ] Run `pnpm exec vitest run tests/main/csp.test.ts tests/main/pluginServe.test.ts tests/main/appServe.test.ts`: fails.
- [ ] Implement. The path must be exactly `/<id>/<file>` (`segmentsOf` from `appServe.ts`, two parts, `isPluginId`, file `main.js` or `styles.css`); the query is ignored. Read with `readSmallBytes(path, fileCap(file))`, `mimeFor` for the type. `registerAppProtocol` always calls `protocol.handle`: the `plugins` host goes to `servePlugin` with `pageOrigin = devOrigin ?? APP_ORIGIN`; any other host goes to `serveApp` when packaged-style and gets a 404 in dev. `main.ts:73` becomes `if (dev) applyDevCsp(dev); registerAppProtocol({ devOrigin: dev ? new URL(dev).origin : null, servable: () => null });` (A8 swaps in `servableFile`). `serveApp` itself is unchanged.
- [ ] Re-run: passes.

### Task A8: Plugins in main: state, scan, install, enable, Restricted mode, IPC, reset
**Model:** sonnet **Depends on:** A2, A4, A5, A6, A7; C's `shared/features.ts` (for the community handlers via A9) **Wave:** 3
**Files:** Create `electron/features/plugins/pluginState.ts` (snapshot, restricted, safe mode, listeners; no `window.ts` import), `electron/features/plugins/plugins.ts`, `electron/features/plugins/pluginInstall.ts`, `electron/features/plugins/pluginAsk.ts`, `shared/ipc/plugins.ts`, `electron/ipc/plugins.ts`. Modify `shared/ipc/index.ts:1-11`, `electron/ipc/validate.ts` (add `pluginId`), `electron/ipc/index.ts`, `electron/main.ts` (imports; `initPlugins()` between `registerIpc()` and `initProjects()`; `servable: servableFile`), `electron/store/dataTransfer.ts:73-86`. Test: modify `tests/validate.test.ts`, `tests/ipc.test.ts` (if it lists parts).
**Interfaces:** Produces the contract's `electron/features/plugins/plugins.ts` (`initPlugins`, `isSafeMode`, `availableThemes`, `startupPalette`, `servableFile`), plus:
```ts
export function onPluginsChanged(cb: () => void): () => void;   // after every snapshot or row change; for window.ts (B)
export function rescanPlugins(): Promise<void>;                  // resolves when the newest scan has been applied
export function installedVersions(): ReadonlyMap<string, string>;
export function isPluginsRestricted(): boolean;
export function runPluginChange<T>(fn: () => Promise<T>): Promise<T>;   // one install/remove at a time, else "Another plugin change is still running. Try again in a moment."
export function commitInstall(id: string, version: string, source: "folder" | "community", now: number): void;  // upsert keeping enabled; clears lastError and starting
// pluginAsk.ts
export async function askOwner(o: { message: string; detail: string; confirm: string }): Promise<boolean>;
// electron/ipc/validate.ts
pluginId: Check<string>;   // isPluginId, "a plugin id"
```
- [ ] Failing tests: `v.pluginId` accepts `"theme-pack"` and refuses `"Theme"`, `"settings"`, `"a"`, `5`; `IPC` contains every `plugins:*` channel of the contract with the right kind.
- [ ] Run `pnpm exec vitest run tests/validate.test.ts tests/ipc.test.ts`: fails.
- [ ] Implement `shared/ipc/plugins.ts` exactly as the contract gives it and merge it as part `plugins`. Handlers: `v.none`, `v.args(v.pluginId)`, `v.args(v.bool)`, `v.args(v.pluginId, v.bool)`, `v.args(v.pluginId, v.raw)` (data-set, straight into `encodePluginData`), and `v.args(v.pluginId, v.oneOf(["start","ok","failed"]), v.line({ max: 2000 }))`.
- [ ] Decisions:
  - **Start.** `initPlugins()` runs synchronously: `safeModeFrom(process.argv, process.env)`, read restricted, apply `sweepStarting` to the rows (always, even in safe mode), then `void rescanPlugins()` unless in safe mode. In safe mode nothing reads a manifest: `plugins:list` and `plugins:themes` return `[]`, every write channel refuses with the safe-mode text, and `startupPalette` returns null.
  - **Scan.** `rescanPlugins` uses a counter: each call bumps `latest`, awaits `scanPluginsFolder`, and returns without applying if superseded (awaiting the newer run's promise instead). It then applies `reconcileRows` and `judgeEntry` with no `await` in between, emits `plugins:changed` (null) and fires the listeners. `plugins:list` and `plugins:themes` await the first scan.
  - **`startupPalette`** reads one manifest with `readSmallFileSync`. It runs before `initPlugins` may have scanned, so it never reads the snapshot.
  - **`set-restricted(false)`:** `askOwner({ message: "Turn off Restricted mode?", detail: "Code plugins you switch on will run inside Project Ops with its full access: they can read your projects, tasks and notes and change your settings. Only do this for plugins you trust.", confirm: "Turn off" })`. After it, check `getWindow()`, then write. Turning it on writes at once. Both return the state in force and emit.
  - **`set-enabled`:** use `enableStep`. On `ask`, call `askOwner({ message: "Let <name> run code?", detail: "A code plugin runs inside Project Ops with its full access. Switch it on only if you trust its author.", confirm: "Switch on" })`, then check `getWindow()`, re-read the entry (it may have been removed) and re-run `enableStep`. Disabling also clears `starting`.
  - **`install-folder`** (inside `runPluginChange`): `pickFolder({ title: "Install a plugin from a folder" })` (`APP_PICK_FOLDER` works), then `getWindow()`, `realpath` and `isDirectory`, then `readSmallFile(manifest)`, `healManifest` and `readPluginSource` (everything is read into memory before anything is written). Then the limit (`"You have 50 plugins, the most there can be. Remove one first."`). For the same id, `askOwner` "Replace <name> <old> with <new>?", then check `getWindow()` again. Then `installFiles`, `commitInstall(…, "folder")`, `await rescanPlugins()`, and return `{ id, name }`. Cancel returns `null`.
  - **`remove`:** `askOwner("Remove <name>?", "Its folder and its saved data are deleted.")`, then `getWindow()`, `removePluginFolder`, `deletePluginRow`, `rescanPlugins`.
  - **`open-folder`:** `mkdir` the root, then `shell.openPath(root)`. **`open-author`:** `openExternalHttps(manifest.authorUrl)`. No link gives `"This plugin has no author link."`.
  - **`activation`:** apply `activationPatch`, then emit only on `failed`.
  - **`data-get`/`data-set`:** refused for an id with no row (`"That plugin is not installed."`). A get with nothing stored returns `null`.
  - **`askOwner`** calls `dialog.showMessageBox(parent, { type: "warning", buttons: [confirm, "Cancel"], defaultId: 1, cancelId: 1, noLink: true, message, detail })`, looking `dialog.showMessageBox` up at call time so the e2e fixture can stub it.
  - **Reset** (`resetData`): after `clearSeenAt()`, call `clearPlugins()`, then `void rescanPlugins()` (rows come back disabled and Restricted mode is on). Import does not touch plugins.
- [ ] Re-run the two tests, then `pnpm exec vitest run tests/main tests/store tests/plugins`.

### Task A9: The community list in main
**Model:** sonnet **Depends on:** A4, A6, A8's exported signatures above; C's `isFeatureOn` **Wave:** 3
**Files:** Create `electron/features/plugins/pluginRemote.ts`, `electron/features/plugins/community.ts`. No test file: the logic is in A4's `communityCore.ts` and A6; this is the thin shell.
**Interfaces:** Produces `listCommunity(): Promise<CommunityPluginView[]>` and `installCommunity(id: string): Promise<void>` (A8's `electron/ipc/plugins.ts` calls them for `plugins:community` and `plugins:community-install`); `fetchPluginBytes(url: string, maxBytes: number): Promise<Buffer>`.
- [ ] Both functions first refuse with `"Community plugins are switched off. Turn them on in Settings > Features."` unless `isFeatureOn("community-plugins", getSettings().features)`, and with the safe-mode text in safe mode.
- [ ] `fetchPluginBytes`: if `!isPluginUrl(url)`, throw. With `APP_PLUGIN_FIXTURES` set (absolute, unpackaged only), map the URL path after `/<owner>/<repo>/main/plugins/` to `<dir>/<rest>`, confined by `realpath` (as in `newsFetch.ts` `readFixture`) and read with `readSmallBytes(…, maxBytes)`. Otherwise `net.fetch(url, { redirect: "error", credentials: "omit", cache: "no-store", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(15000) })`, then `readCappedBytes`. Texts: `"Could not reach GitHub. Check your connection and try again."`, `"GitHub took too long to answer. Try again later."`, `"GitHub answered with an error (<status>). Try again later."`. Log the host only.
- [ ] `listCommunity`: fetch the list (`COMMUNITY_LIST_MAX_BYTES`), `JSON.parse` it (a failure gives `"The community list could not be read. Try again later."`), then `parseRegistry` and `communityViews(list, installedVersions(), app.getVersion())`.
- [ ] `installCommunity` (inside `runPluginChange`): fetch the list fresh and find the id (`"That plugin is no longer in the community list."`). Refuse a `needs-app` entry, and a `code` entry while Restricted mode is on (the Restricted-mode text from A5). Then `downloadAndCheck(entry, (name, max) => fetchPluginBytes(registryFileUrl(id, name), max))`, check `getWindow()`, re-check Restricted mode for a code entry, call `installFiles`, then `commitInstall(id, entry.version, "community", Date.now())` and `await rescanPlugins()`. There is no native confirm: the click is the request, and a new plugin installs disabled.

### Task A10: `plugins/registry.json`, its script and its test
**Model:** haiku **Depends on:** A4; B's theme-pack task (`plugins/theme-pack/manifest.json`) **Wave:** 3
**Files:** Create `plugins/registry.json`, `scripts/plugin-registry.mjs`, `tests/plugins/registryFiles.test.ts`. Modify `package.json` scripts: `"plugins:registry": "node scripts/plugin-registry.mjs"`.
- [ ] Failing test:
```ts
it("every entry parses, and nothing is dropped", () => expect(parseRegistry(raw)).toHaveLength(raw.plugins.length));
it("every listed file exists with that size and sha256", …)
it("each manifest heals, its id is its folder, its version and kind equal the list's", …)
it("every folder under plugins/ has an entry", …)   // readdirSync("plugins", { withFileTypes: true }).filter(d => d.isDirectory())
```
- [ ] The script reads `plugins/registry.json`. For each entry it rewrites `files` from the `PLUGIN_FILES` names present in `plugins/<id>/` (size from `statSync`, sha256 of the bytes), and copies `name`, `author`, `description`, `version`, `minAppVersion` and `kind` from the manifest. It adds an entry for a folder that has none. `--check` writes nothing and exits 1 when the file would change. Two-space JSON, trailing newline.
- [ ] Run `pnpm plugins:registry`, then `pnpm exec vitest run tests/plugins/registryFiles.test.ts`: passes.

## Area B: themes and the theme pack

Area B opens theme ids up to plugin themes (`shared/theme.ts`, the settings heal), fixes first paint and the window colour for a plugin theme, makes the page resolve against built-in plus plugin themes, and ships the theme pack plugin. It assumes area A's first task (the move of `color.ts`, `contrastRules.ts`, `tokenList.ts` to `shared/theme/`, imports updated) has landed before B1 starts.

Additions to the Shared contract made by this area (listed again in the report):

```ts
// shared/theme.ts (B1)
export const DEFAULT_THEME: BuiltinThemeId;            // brand.defaultTheme when built-in, else "kojima"
export const THEME_REF: RegExp;                        // ^[a-z][a-z0-9-]{1,31}\.[a-z][a-z0-9-]{0,31}$  (plugin refs only)
export const isThemeRef: (x: unknown) => x is ThemeRef; // isBuiltinTheme(x) || THEME_REF.test(x)
export function windowBackground(v: { theme: ThemeRef; mode: ResolvedMode; contrast: Contrast }, palette: ThemePalette | null): string;
// shared/ipc/bridge.ts (B2)
initialTheme: { theme: ThemeRef; mode: ResolvedMode; contrast: Contrast; tokens: ThemePalette | null };
// electron/features/plugins/plugins.ts (area A must also export)
export function pluginThemePalette(ref: ThemeRef, mode: ResolvedMode, contrast: Contrast): ThemePalette | null; // from the last scan; null when not available now
export function onPluginsChanged(cb: () => void): () => void;   // fires after every change that can change availableThemes()
// renderer/hooks/usePlugins.ts (area D must also export)
export function usePluginThemesLoaded(): boolean;     // false until the first plugins:themes answer, like useSettingsLoaded
```

Why `THEME_REF` differs from the contract: the contract's `^[a-z][a-z0-9-]{0,31}(\.…)?$` accepts any bare word, so `lightTheme: "x"` would heal as valid and `tests/store/settings.test.ts` line 102 (`healSettingsPatch({ lightTheme: "x", darkTheme: null })` is `{}`) would break. A bare reference is only ever a built-in id; the plugin part follows `PLUGIN_ID` (two characters at least).

### Task B1: theme references in `shared/theme.ts` and every user of the old names
**Model:** sonnet **Depends on:** A's move task **Wave:** 1 (starts after A's move lands; it edits files that task touches)
**Files:**
- Modify: `shared/theme.ts` (all of it, 73 lines), `shared/settings.ts` lines 6, 11-12, 38, 59-62 only (area C adds `features` in the same file: one owner for the file, these lines are B's), `shared/ipc/bridge.ts` line 1 and 11 (type rename only), `electron/preload.ts` lines 4 and 32 (rename only), `electron/window.ts` lines 6 and 37-41, `electron/store/settings.ts` lines 3 and 42-43, `renderer/theme/useTheme.ts` lines 2, 26, 41 (types only), `renderer/settings/themeControlsModel.ts`, `renderer/settings/ThemeControls.tsx` lines 1, 15-20, 33, 37, `renderer/apps/styleguide/PaletteCard.tsx` line 3 and 7, `shared/theme/contrastRules.ts` (the `ThemeId` import and `parseThemeBlock`'s parameter type), `scripts/lib/themeCheckEntry.ts` line 4 (names only)
- Test: `tests/theme.test.ts` (the "theme helpers" block, lines 152-196), `tests/settings/themeControlsModel.test.ts`, Create `tests/settings/themeRefHeal.test.ts`
**Interfaces:** Consumes `ThemePalette`, `BaseToken` from `shared/theme/tokens.ts`. Produces everything listed for `shared/theme.ts` in the Shared contract plus `DEFAULT_THEME`, the narrower `THEME_REF`, `windowBackground`, and:
```ts
export const WINDOW_BG: Record<BuiltinThemeId, Record<ResolvedMode, Record<Contrast, string>>>;  // unchanged values
export interface VariantSettings { mode: "system" | "light" | "dark"; lightTheme: ThemeRef; darkTheme: ThemeRef; lightContrast: Contrast; darkContrast: Contrast }
export const variantKey: (theme: ThemeRef, contrast: Contrast) => string;            // "theme-pack.solarized:soft"
export function parseVariantKey(key: unknown): { theme: ThemeRef; contrast: Contrast } | null;   // isThemeRef on the theme part
export function themeVariants(): { theme: BuiltinThemeId; themeName: string; mode: ResolvedMode; contrast: Contrast; label: string }[]; // built-ins only, unchanged
// renderer/settings/themeControlsModel.ts
export function selectedVariant(s: VariantSettings-like, mode: ResolvedMode, available: readonly ThemeEntry[]): string;
```

- [ ] Write the failing tests. In `tests/theme.test.ts`, replace `isThemeId` with `isBuiltinTheme` and add:
```ts
const PACK: ThemeEntry = { ref: "theme-pack.solarized", name: "Solarized", builtin: false, modes: { light: ["soft", "hard"], dark: ["hard"] } };
const s = { mode: "dark", lightTheme: "kojima", darkTheme: "theme-pack.solarized", lightContrast: "hard", darkContrast: "soft" } as const;
it("theme refs", () => {
  for (const ok of ["kojima", "theme-pack.solarized", "ab.c", "my-pack.tokyo-night"]) expect(isThemeRef(ok)).toBe(true);
  for (const bad of ["x", "nope", "a.b", "theme-pack.", ".solarized", "Theme-pack.x", "a.b.c", "x".repeat(33) + ".a", 4, null]) expect(isThemeRef(bad)).toBe(false);
});
it("an unavailable theme resolves to the default; the stored choice is not touched", () => {
  const frozen = Object.freeze({ ...s });
  expect(resolveVariant(frozen, true)).toEqual({ theme: DEFAULT_THEME, mode: "dark", contrast: "soft" });
  expect(resolveVariant(frozen, true, BUILTIN_THEME_ENTRIES)).toEqual({ theme: "kojima", mode: "dark", contrast: "soft" });
  expect(frozen.darkTheme).toBe("theme-pack.solarized");
});
it("an available theme resolves to itself, and a missing contrast to the one that exists", () => {
  expect(resolveVariant(s, true, [...BUILTIN_THEME_ENTRIES, PACK])).toEqual({ theme: "theme-pack.solarized", mode: "dark", contrast: "hard" });
  expect(resolveVariant({ ...s, mode: "light", lightTheme: "theme-pack.solarized" }, true, [...BUILTIN_THEME_ENTRIES, PACK]).theme).toBe("theme-pack.solarized");
});
it("a theme without the mode in force resolves to the default", () => {
  const darkOnly = { ...PACK, modes: { dark: ["hard"] as const } };
  expect(resolveVariant({ ...s, mode: "light", lightTheme: PACK.ref }, false, [...BUILTIN_THEME_ENTRIES, darkOnly]).theme).toBe("kojima");
});
it("per-mode options: built-ins first, plugins by name, the not-installed entry last", () => {
  const z = { ...PACK, ref: "zz.alpha", name: "Alpha" };
  const dark = variantOptions("dark", [...BUILTIN_THEME_ENTRIES, PACK, z], "gone.tokyo-night:soft");
  expect(dark.slice(0, 10).map((o) => o.value)).toEqual(THEMES.flatMap((t) => [`${t.id}:soft`, `${t.id}:hard`]));
  expect(dark.slice(10)).toEqual([
    { value: "zz.alpha:hard", label: "Alpha Hard" },
    { value: "theme-pack.solarized:hard", label: "Solarized Hard" },
    { value: "gone.tokyo-night:soft", label: "Tokyo night (not installed)" },
  ]);
  expect(variantOptions("light", BUILTIN_THEME_ENTRIES, "kojima:soft")).toHaveLength(10);
});
it("window background: built-in from WINDOW_BG, plugin from its bg", () => {
  expect(windowBackground({ theme: "nord", mode: "dark", contrast: "soft" }, null)).toBe(WINDOW_BG.nord.dark.soft);
  expect(windowBackground({ theme: "theme-pack.solarized", mode: "dark", contrast: "hard" }, { ...palette, bg: "#002b36" })).toBe("#002b36");
  expect(windowBackground({ theme: "theme-pack.solarized", mode: "dark", contrast: "hard" }, null)).toBe(WINDOW_BG[DEFAULT_THEME].dark.hard);
});
```
(`palette` is any 13-token object, e.g. `parse("kojima", "dark", "hard")`.) Update "lists a dropdown option per theme and contrast" to `variantOptions("dark", BUILTIN_THEME_ENTRIES)`. In `tests/settings/themeRefHeal.test.ts`:
```ts
expect(healSettingsPatch({ lightTheme: "theme-pack.solarized", darkTheme: "theme-pack.rose-pine" })).toEqual({ lightTheme: "theme-pack.solarized", darkTheme: "theme-pack.rose-pine" });
expect(healSettingsPatch({ lightTheme: "theme-pack.", darkTheme: "Theme.X" })).toEqual({});
expect(healSettingsPatch({ theme: "theme-pack.solarized" })).toEqual({});    // the legacy key only ever held built-ins
expect(healSettings({ ...defaultSettings(), darkTheme: "gone.theme" }).darkTheme).toBe("gone.theme");  // kept while unavailable
```
In `themeControlsModel.test.ts` add: `selectedVariant({ ...s, darkTheme: PACK.ref, darkContrast: "soft" }, "dark", [...BUILTIN_THEME_ENTRIES, PACK])` is `"theme-pack.solarized:hard"` (the contrast that exists), with only `BUILTIN_THEME_ENTRIES` it is `"theme-pack.solarized:soft"` (the stored key, which matches the not-installed option), and `patchForVariant("dark", "theme-pack.solarized:hard")` is `{ darkTheme: "theme-pack.solarized", darkContrast: "hard" }`.
- [ ] Run `pnpm exec vitest run tests/theme.test.ts tests/settings/themeRefHeal.test.ts tests/settings/themeControlsModel.test.ts`; they fail.
- [ ] Implement `shared/theme.ts`. Decisions: `BUILTIN_THEME_ENTRIES` is `THEMES` with `builtin: true` and both contrasts in both modes. `resolveVariant(s, dark, available = BUILTIN_THEME_ENTRIES)`: take the stored theme and contrast of the mode in force; look the ref up in `available`; if absent or lacking that mode, return `DEFAULT_THEME` with the stored contrast; if the mode lacks the stored contrast, return the first contrast it has. `variantOptions(mode, available, stored?)`: entries that have `mode`, built-ins in `THEMES` order then plugin entries by `name` (`localeCompare`, then `ref`), one option per contrast the mode has, in `CONTRASTS` order, label `${name} ${contrastName}`; when `stored` parses and no option has its theme, append `{ value: stored, label: "<local id with hyphens as spaces, first letter upper case> (not installed)" }`. `shared/theme.ts` may import `brand` (no cycle: `brand.ts` imports nothing) but never `shared/plugins/*` (that module imports this one).
- [ ] Settings: `lightTheme`/`darkTheme: ThemeRef`; heal with `isThemeRef`; the legacy `theme` key with `isBuiltinTheme`; `defaultSettings` uses `DEFAULT_THEME`.
- [ ] Callers, compile-level only (B2 and B3 add the plugin behaviour): `window.ts` and `store/settings.ts` compute the colour as `windowBackground(resolveVariant(s, nativeTheme.shouldUseDarkColors), null)`; the preload uses `isBuiltinTheme` and `DEFAULT_THEME`; `ThemeControls` calls `variantOptions(mode, BUILTIN_THEME_ENTRIES, selectedVariant(...))` once per dropdown (light options for the Light theme, dark for the Dark theme) and `selectedVariant(settings, mode, BUILTIN_THEME_ENTRIES)`; `PaletteCard`'s `theme` becomes `ThemeRef`; `parseThemeBlock` takes `BuiltinThemeId`.
- [ ] Run the three test files again; they pass. Run `pnpm typecheck` (the whole tree must compile at the end of wave 1).

### Task B2: first paint and the window colour for a plugin theme
**Model:** sonnet **Depends on:** B1, A's `startupPalette`, `availableThemes`, `pluginThemePalette`, `onPluginsChanged`, A's `themeRule` **Wave:** 2
**Files:**
- Create: `electron/features/themeWindow.ts` (imports electron and plugins.ts), `electron/features/themeWindowCore.ts` (pure), `shared/theme/startupArg.ts` (pure: what main writes, what the preload reads), `renderer/theme/themeStyle.ts` (owns the one `<style>` element)
- Modify: `electron/window.ts` lines 37-41 (`variantOf`, `backgroundFor` go), 70, 78, 99-102 and 114-115 (repaint on plugin changes, unsubscribe on close); `electron/store/settings.ts` lines 39-45 (`applySettingsToNative` takes the colour from `themeBackground`); `electron/preload.ts` lines 29-33; `shared/ipc/bridge.ts` lines 1, 10-11; `renderer/main.tsx` lines 15-19
- Test: Create `tests/main/themeWindowCore.test.ts`, `tests/theme/startupArg.test.ts`
**Interfaces:** Consumes `startupPalette`, `availableThemes`, `pluginThemePalette`, `onPluginsChanged` (plugins.ts), `themeRule` (`shared/plugins/themes.ts`), `resolveVariant`, `windowBackground`, `BUILTIN_THEME_ENTRIES`, `DEFAULT_THEME` (B1). Produces:
```ts
// electron/features/themeWindowCore.ts
export interface WindowTheme { theme: ThemeRef; mode: ResolvedMode; contrast: Contrast; palette: ThemePalette | null; bg: string }
export function startupTheme(s: VariantSettings, systemDark: boolean, readPalette: (ref: ThemeRef, m: ResolvedMode, c: Contrast) => ThemePalette | null): WindowTheme;
export function liveTheme(s: VariantSettings, systemDark: boolean, available: readonly ThemeEntry[], palette: (ref, m, c) => ThemePalette | null): WindowTheme;
// electron/features/themeWindow.ts
export function windowThemeAtStart(s: Settings): WindowTheme;   // before the scan: startupPalette
export function themeBackground(s: Settings): string;           // after the scan: availableThemes + pluginThemePalette
// shared/theme/startupArg.ts
export const THEME_ARG = "--app-theme="; export const TOKENS_ARG = "--app-theme-tokens=";
export function themeArgs(t: Pick<WindowTheme, "theme" | "mode" | "contrast" | "palette">): string[];   // one or two argv entries
export function initialThemeFromArgv(argv: readonly string[]): AppBridge["initialTheme"];
// renderer/theme/themeStyle.ts
export function writeThemeStyle(css: string): void;   // creates <style id="app-plugin-themes"> once in <head>; sets textContent only when it differs
```
- [ ] Failing tests. `themeWindowCore.test.ts` (Review Focus 2, main side):
```ts
const s = { mode: "dark", lightTheme: "kojima", darkTheme: "theme-pack.solarized", lightContrast: "hard", darkContrast: "hard" } as const;
it("plugin removed, disabled or safe mode at start: default theme, default colour, no tokens", () => {
  expect(startupTheme(s, true, () => null)).toEqual({ theme: "kojima", mode: "dark", contrast: "hard", palette: null, bg: WINDOW_BG.kojima.dark.hard });
});
it("plugin theme at start: its bg and its 13 values", () => {
  const t = startupTheme(s, true, (ref, m, c) => (ref === s.darkTheme && m === "dark" && c === "hard" ? P : null));
  expect(t).toEqual({ theme: "theme-pack.solarized", mode: "dark", contrast: "hard", palette: P, bg: P.bg });
});
it("a built-in theme never reads a manifest", () => { const spy = vi.fn(); startupTheme({ ...s, darkTheme: "nord" }, true, spy); expect(spy).not.toHaveBeenCalled(); });
it("after the scan: unavailable falls back, available returns", () => {
  expect(liveTheme(s, true, BUILTIN_THEME_ENTRIES, () => P).bg).toBe(WINDOW_BG.kojima.dark.hard);
  expect(liveTheme(s, true, [...BUILTIN_THEME_ENTRIES, ENTRY], () => P)).toMatchObject({ theme: s.darkTheme, bg: P.bg });
});
it("an available theme whose palette cannot be read falls back too", () => {
  expect(liveTheme(s, true, [...BUILTIN_THEME_ENTRIES, ENTRY], () => null).theme).toBe("kojima");
});
```
`startupArg.test.ts`: `themeArgs` of a built-in gives exactly `["--app-theme=nord:dark:soft"]`; of a plugin theme two entries, the second `--app-theme-tokens=` followed by the 13 values in `BASE_TOKENS` order joined by `,`; `initialThemeFromArgv(themeArgs(x))` round-trips (`tokens` equal to the palette); junk falls back: no argument gives `{ theme: DEFAULT_THEME, mode: "dark", contrast: "hard", tokens: null }`; a plugin ref with no tokens, 12 tokens, a 3-digit hex or an upper-case hex gives `DEFAULT_THEME` and `tokens: null`; a built-in with stray tokens gives `tokens: null`.
- [ ] Run `pnpm exec vitest run tests/main/themeWindowCore.test.ts tests/theme/startupArg.test.ts`; they fail.
- [ ] Implement. Decisions: `startupTheme` resolves against `BUILTIN_THEME_ENTRIES` plus, when the stored theme of the mode in force is not built-in, an entry built from `readPalette`'s answer (one call, the stored contrast; A's `startupPalette` already applies the soft/hard fallback); null means default. `createWindow` calls `windowThemeAtStart(settings)` once and uses it for both `backgroundColor` and `additionalArguments: themeArgs(t)`. `paint` (settings change, `nativeTheme` update, and a new `onPluginsChanged` subscription) and `applySettingsToNative` use `themeBackground`. `main.ts` is not changed by B: it already creates the window before A adds `initPlugins()` after `openMainWindow()`, which is the order the spec wants; say so to area A if their task moves it. The preload body becomes `initialTheme: initialThemeFromArgv(process.argv)`. `main.tsx`: after the three data attributes, when `initial.tokens` is set, `writeThemeStyle(themeRule(initial.theme, initial.mode, initial.contrast, initial.tokens))`.
- [ ] Run the two test files; they pass. Then `pnpm typecheck`.

### Task B3: the page resolves against plugin themes; Theme controls per mode
**Model:** sonnet **Depends on:** B1, B2 (`writeThemeStyle`), D's `usePluginThemes` and `usePluginThemesLoaded`, A's `toThemeEntry`, `themeCss` **Wave:** 3
**Files:**
- Create: `renderer/theme/themeModel.ts` (pure)
- Modify: `renderer/theme/useTheme.ts` (all of `useTheme`, plus a new `useThemeEntries`), `renderer/settings/ThemeControls.tsx`, `renderer/apps/styleguide/SpecimenFrame.tsx` lines 4, 13-16
- Test: Create `tests/apps/themeModel.test.ts`; extend `tests/settings/themeControlsModel.test.ts`
**Interfaces:** Produces:
```ts
// renderer/theme/themeModel.ts
export function themeEntries(plugins: readonly PluginThemeView[]): ThemeEntry[];   // BUILTIN_THEME_ENTRIES then plugins.map(toThemeEntry)
export function pageTheme(s: VariantSettings, systemDark: boolean, plugins: readonly PluginThemeView[]): { theme: ThemeRef; mode: ResolvedMode; contrast: Contrast; css: string };
// renderer/theme/useTheme.ts
export function useThemeEntries(): readonly ThemeEntry[];   // memoised on the usePluginThemes() array
export function useTheme(): { theme: ThemeRef; mode: ResolvedMode; contrast: Contrast };
```
- [ ] Failing tests (Review Focus 2, page side), with a `VIEW: PluginThemeView` for `theme-pack.solarized` having all four variants:
```ts
const s = { mode: "dark", lightTheme: "kojima", darkTheme: "theme-pack.solarized", lightContrast: "hard", darkContrast: "soft" } as const;
expect(pageTheme(s, true, [])).toEqual({ theme: "kojima", mode: "dark", contrast: "soft", css: "" });
expect(pageTheme(s, true, [VIEW])).toMatchObject({ theme: "theme-pack.solarized", contrast: "soft" });
expect(pageTheme(s, true, [VIEW]).css).toBe(themeCss([VIEW]));
expect(pageTheme(s, true, [VIEW]).css).toContain('[data-theme="theme-pack.solarized"][data-mode="dark"][data-contrast="soft"]');
expect(themeEntries([VIEW]).map((e) => e.ref)).toEqual([...THEMES.map((t) => t.id), "theme-pack.solarized"]);
```
and in `themeControlsModel.test.ts`, the plugin removed then back: `variantOptions("dark", themeEntries([]), selectedVariant(s, "dark", themeEntries([])))` ends with `{ value: "theme-pack.solarized:soft", label: "Solarized (not installed)" }`; with `themeEntries([VIEW])` it has `{ value: "theme-pack.solarized:soft", label: "Solarized Soft" }` and no "(not installed)" label.
- [ ] Run `pnpm exec vitest run tests/apps/themeModel.test.ts tests/settings/themeControlsModel.test.ts`; they fail.
- [ ] Implement. Decisions: `useTheme` waits for both `useSettingsLoaded()` and `usePluginThemesLoaded()` before it touches `<html>` or the style element, so the rule `main.tsx` wrote stays until the full list replaces it (no flash to the default). In one `useLayoutEffect`: `writeThemeStyle(css)` first, then `applyTheme(...)`, so `applyTheme`'s `getComputedStyle` reads `--surface` and `--text` from the new rule when the accent override nudges `--accent-text`. `applyTheme` itself is unchanged apart from `theme: ThemeRef`. `ThemeControls` takes `useThemeEntries()` in place of `BUILTIN_THEME_ENTRIES`. `SpecimenFrame` resolves its theme with `resolveVariant({ ...settings, mode }, false, entries)` so an unavailable plugin theme shows the default, never an unstyled frame.
- [ ] Run the two test files; they pass.

### Task B4: plugin themes on the styleguide's Palettes sheet
**Model:** haiku **Depends on:** B3 (the style element carries every plugin variant), D's `usePluginThemes` **Wave:** 3
**Files:** Create `renderer/apps/styleguide/paletteModel.ts`; Modify `renderer/apps/styleguide/entries/foundations/palettes.tsx`, `renderer/apps/styleguide/PaletteCard.tsx` (the `PaletteVariant` interface moves to `paletteModel.ts`, re-imported); Test: Create `tests/apps/paletteModel.test.ts`
**Interfaces:** Produces `export interface PaletteVariant { theme: ThemeRef; themeName: string; mode: ResolvedMode; contrast: Contrast }` and `export function paletteGroups(plugins: readonly PluginThemeView[]): { theme: ThemeRef; name: string; variants: PaletteVariant[] }[]` (built-ins in `THEMES` order, then plugins by name; a plugin theme lists only the variants its definition holds, not the fallbacks).
- [ ] Failing test: `paletteGroups([])` has 5 groups of 4; with a `VIEW` that holds only `dark.hard`, the sixth group is `{ theme: "theme-pack.solarized", name: "Solarized", variants: [{ theme: "theme-pack.solarized", themeName: "Solarized", mode: "dark", contrast: "hard" }] }`; two plugin views named "Zed" and "Alpha" come out Alpha first.
- [ ] Run `pnpm exec vitest run tests/apps/paletteModel.test.ts`; it fails. Implement; `palettes.tsx` renders `paletteGroups(usePluginThemes())`; add `"shared/plugins/themes.ts"` to the entry's `exports` and a note "Plugin themes follow the built-in ones; enable one in Settings > Plugins to see it here." Run again; it passes.

### Task B5: `pnpm theme:check <plugin folder>`
**Model:** sonnet **Depends on:** B1, A's `healManifest`, `PLUGIN_LIMITS`, `PLUGIN_FILES` **Wave:** 2
**Files:** Create `scripts/lib/pluginThemeCheck.ts` (pure: no fs); Modify `scripts/lib/themeCheckEntry.ts` (argument dispatch; the result-line formatting moves to the new file and both reports use it), `scripts/theme-check.mjs` line 1 (usage comment); Test: Create `tests/pluginThemeCheck.test.ts`
**Interfaces:** Produces `export function formatResults(results: RuleResult[]): string[]` and `export function pluginThemeReport(raw: unknown): { lines: string[]; checks: number; failed: number }`.
- [ ] Failing tests: a manifest that `healManifest` refuses gives `failed: 1` and a line with its reason; a valid manifest with one theme whose `dark.soft` has 12 tokens gives a line `FAIL dark soft: dropped (a token is missing or not #rrggbb)` and still checks the other variants; a variant with `text` equal to `bg` fails `text / bg` with a `try #…` suggestion; a theme with both contrasts in a mode adds the `soft text contrast below hard` check; a mode with one contrast prints `light soft: uses hard` and counts no failure; the theme pack manifest itself (read in the test) gives `failed: 0`.
- [ ] Run `pnpm exec vitest run tests/pluginThemeCheck.test.ts`; it fails.
- [ ] Implement. Decisions: `run(root, args)` treats `args[0]` as a plugin folder when it contains `/` or names a folder holding `manifest.json` (resolved from the current directory); it refuses a manifest that is a symlink, not a regular file, or over `PLUGIN_LIMITS.manifestBytes`, with one owner-readable line and exit 1. Dropped themes and variants are found by comparing the raw `contributes.themes` with the healed ones. A plugin report has no `WINDOW_BG` check (the window uses the variant's `bg`). Exit code 1 when anything failed. Run the test; it passes, then `pnpm theme:check plugins/theme-pack` once B6 exists.

### Task B6: the theme pack plugin
**Model:** sonnet **Depends on:** A's `healManifest`, `contrastWarnings`; B5 for the tuning loop **Wave:** 2 (finish after B5)
**Files:** Create `plugins/theme-pack/manifest.json`, `plugins/theme-pack/README.md`; Modify `THIRD_PARTY_NOTICES.md` (four `## <name> colour palette` sections; area D's docs task also edits this file: one owner per wave); Test: Create `tests/plugins/themePack.test.ts`
- [ ] Failing test (`tests/plugins/themePack.test.ts`):
```ts
const raw = JSON.parse(readFileSync("plugins/theme-pack/manifest.json", "utf8"));
const healed = healManifest(raw);
it("heals cleanly and is data only", () => {
  expect(healed.ok).toBe(true);
  const m = (healed as { manifest: PluginManifest }).manifest;
  expect(m).toMatchObject({ id: "theme-pack", manifestVersion: 1, version: "1.0.0", minAppVersion: "0.13.0", renderer: false, hasMainPart: false, apiVersion: null });
  expect(pluginKind(m)).toBe("data");
  expect(m.themes.map((t) => t.id)).toEqual(["solarized", "tokyo-night", "rose-pine", "everforest"]);
  expect(m.themes.map((t) => t.variants)).toEqual(raw.contributes.themes.map((t: PluginThemeDef) => t.variants)); // nothing dropped
});
it("holds only manifest.json and README.md", () => expect(readdirSync("plugins/theme-pack").sort()).toEqual(["README.md", "manifest.json"]));
describe.each(themes.flatMap((t) => MODES.flatMap((m) => CONTRASTS.map((c) => [t, m, c.id] as const))))("%s %s %s", (t, m, c) => {
  it("has the variant with lower-case hex", () => expect(Object.values(t.variants[m]![c]!).every((v) => /^#[0-9a-f]{6}$/.test(v))).toBe(true));
  it.each(checkPalette(t.variants[m]![c]!).map((r) => [`${r.rule.fg} on ${r.rule.bg}`, r] as const))("%s", (_n, r) => expect(r.ratio).toBeGreaterThanOrEqual(r.rule.min));
});
it("soft is below hard in every mode and no theme has a contrast warning", () => {
  for (const t of themes) { expect(contrastWarnings(t)).toBe(0); for (const m of MODES) expect(softBelowHard(t.variants[m]!.soft!, t.variants[m]!.hard!)).toBe(true); }
});
```
- [ ] Run `pnpm exec vitest run tests/plugins/themePack.test.ts`; it fails (no file).
- [ ] Check each licence at its upstream repository before copying a value (all four are expected to be MIT; record the copyright line exactly as upstream has it).
- [ ] Write the manifest: `manifestVersion` 1, `id` "theme-pack", `name` "Theme pack", `version` "1.0.0", `minAppVersion` "0.13.0", the spec's description, `author`, `authorUrl`; no `renderer`, no `apiVersion` (the spec's sample manifest shows both; for this data-only plugin they are wrong). Theme names: "Solarized", "Tokyo Night", "Rosé Pine", "Everforest". All hex lower case.
- [ ] Mapping rule (as `nord.css` and `gruvbox.css` do it): `bg` is the darkest page step in dark and the page paper in light; `surface` one step toward the text; `surface-raised` the step after that (lightest of the three in dark, darkest of the three in light); `text` the strongest foreground; `text-muted` the palette's "subtle/comment" step, raised until it reaches 4.5 on `surface-raised`; `line` a background step between `surface-raised` and `text-muted` (not checked); `accent` the theme's signature colour, the bright form in dark and the dark form in light; `accent-text` equal to `accent` where it passes, else darker (light) or lighter (dark); `accent-ink` the darkest background in dark, the lightest in light; `danger` the palette red; `danger-text` a lighter coral in dark, a darker red in light; `danger-ink` like `accent-ink`; `success` the palette green (Rosé Pine: pine/foam, it has no green). **Hard vs soft:** hard takes the palette's deepest dark and brightest light background and its strongest text; soft moves `bg` one step toward the text (the palette's own soft background where it has one) and `text` one step quieter; accent, danger, success and the inks stay the same unless the report fails them; change `surface`/`surface-raised` as little as possible. Then `pnpm theme:check plugins/theme-pack` until `0 failed`.
- [ ] Source values (verify every one against the upstream repository; a value marked † I am less sure of):
  - **Solarized** (Ethan Schoonover, altercation/solarized): base03 `#002b36`, base02 `#073642`, base01 `#586e75`, base00 `#657b83`, base0 `#839496`, base1 `#93a1a1`, base2 `#eee8d5`, base3 `#fdf6e3`; yellow `#b58900`, orange `#cb4b16`, red `#dc322f`, magenta `#d33682`, violet `#6c71c4`, blue `#268bd2`, cyan `#2aa198`, green `#859900`. Accent blue. Dark: bg base03 (hard deepened, e.g. toward `#00212b`), surface base02, raised a step lighter than base02 (Solarized has no step there; invent one); text hard base2-ward, soft base1; muted base0. Light: bg base3 (hard), base2 for soft's bg; text base02 hard, base01 soft; muted base00 darkened. Expect heavy tuning: base0 on base03 is 4.75, blue on base02 3.53, green on base02 4.06, red on base03 3.25 (passes 3 as a fill, not as text), blue on base2 3.00, green on base2 2.62, base01 on base2 4.39. Note each change in the README.
  - **Tokyo Night** (enkia, enkia/tokyo-night-vscode-theme): Night bg `#1a1b26`, bg_dark `#16161e`, Storm bg `#24283b`, highlight `#292e42`, terminal black `#414868`, fg `#c0caf5`, fg_dark `#a9b1d6`, comment `#565f89`, dark5 `#737aa2`, blue `#7aa2f7`, cyan `#7dcfff`, magenta `#bb9af7`, orange `#ff9e64`, yellow `#e0af68`, green `#9ece6a`, red `#f7768e`, red1 `#db4b4b`. Dark hard bg `#16161e` or Night, soft bg Storm; accent blue; muted from fg_dark (comment fails at 2.76). Light: enkia's Tokyo Night Light: bg `#e6e7ed`†, fg `#343b58`†, blue `#34548a`†, green `#33635c`†, red `#8c4351`†, comment `#9699a3`†. folke's Tokyo Night Day (tokyonight.nvim, Apache-2.0): bg `#e1e2e7`, fg `#3760bf`, blue `#2e7de9`, green `#587539`, red `#f52a65`, bg_highlight `#c4c8da`†, fg_dark `#6172b0`†. The spec says "Day (enkia)", but Day is folke's; see the report. Default: use enkia's Light values and name nothing "Day" in the manifest.
  - **Rosé Pine** (rose-pine/rose-pine-theme): Main base `#191724`, surface `#1f1d2e`, overlay `#26233a`, muted `#6e6a86`, subtle `#908caa`, text `#e0def4`, love `#eb6f92`, gold `#f6c177`, rose `#ebbcba`, pine `#31748f`, foam `#9ccfd8`, iris `#c4a7e7`, highlight med `#403d52`; Moon base `#232136`, surface `#2a273f`, overlay `#393552`, rose `#ea9a97`, pine `#3e8fb0`, highlight med `#44415a`; Dawn base `#faf4ed`, surface `#fffaf3`, overlay `#f2e9e1`, muted `#9893a5`, subtle `#797593`, text `#575279`, love `#b4637a`, gold `#ea9d34`, rose `#d7827e`, pine `#286983`, foam `#56949f`, iris `#907aa9`, highlight med `#dfdad9`. Dark hard = Main, dark soft = Moon; light hard and soft = Dawn, soft with bg `overlay`-ward and text lightened. Accent iris, danger love, success foam (dark) and pine (light). Dawn subtle on overlay is 3.67 and iris 3.16, love 3.50: darken for light.
  - **Everforest** (sainnhe/everforest): dark bg0 hard `#272e33`, medium `#2d353b`, soft `#333c43`; bg1 hard `#2e383c`, medium `#343f44`, soft `#3a464c`; bg2 hard `#374145`, medium `#3d484d`, soft `#434f55`; fg `#d3c6aa`; red `#e67e80`, orange `#e69875`, yellow `#dbbc7f`, green `#a7c080`, aqua `#83c092`, blue `#7fbbb3`, purple `#d699b6`; grey0 `#7a8478`, grey1 `#859289`, grey2 `#9da9a0`. Light bg0 hard `#fffbef`, medium `#fdf6e3`, soft `#f3ead3`; bg1 hard `#f8f5e4`†, soft `#eae4ca`†; bg2 hard `#f2efdf`†, soft `#e5dfc5`†; fg `#5c6a72`; red `#f85552`, orange `#f57d26`, yellow `#dfa000`, green `#8da101`, aqua `#35a77c`, blue `#3a94c5`, purple `#df69ba`; grey0 `#a6b0a0`, grey1 `#939f91`, grey2 `#829181`. Hard uses the hard ramp, soft the soft ramp (bg0, bg1, bg2 as bg, surface, raised). Accent green, success aqua, danger red. Light greens, aqua, red and greys all fail as text (2.4 to 3.0): darken them; dark grey2 on bg2 is 4.30, so muted needs lifting.
- [ ] README: what the plugin is (data only, how to install from a folder), the four themes with credit, upstream URL and licence, and a table per theme of every colour that differs from the stock palette (token, variant, stock value, used value, why). Notices: one section per palette in the Gruvbox section's shape (heading, source URL, licence and copyright line, licence text).
- [ ] Run `pnpm exec vitest run tests/plugins/themePack.test.ts tests/changelog.test.ts tests/pluginThemeCheck.test.ts`; all pass.

## Area C: features and the contribution registry

Area C owns the feature registry, the gating it drives in the page and in main, Settings > Features, and the
contribution registry that replaces the fixed `APPS` constant. Gating means "not rendered, not registered, not
scheduled". No handler, table or migration changes. All new pure code has a test. Workers run only their own test
files (`pnpm exec vitest run tests/<file>`).

Contract changes this area relies on (the coordinator applies them to the Shared contract):

```ts
// renderer/apps/types.ts
export type AppCommand = CommandSpec & { run?: () => void; feature?: FeatureId };   // `feature`: hidden while that feature is off
export interface AppDefinition { id; name; icon: IconName; summary;
  component: LazyExoticComponent<ComponentType> | ComponentType; commands?: readonly AppCommand[];
  feature?: FeatureId; plugin?: string }                       // plugin = the owning plugin id
// renderer/shell/registry/registryModel.ts
export interface PluginOwner { id: string; name: string }      // every register* takes this, not a bare id:
                                                               // screens sort by plugin name, global commands group under it
export function registerPluginScreen(owner: PluginOwner, def: PluginScreenDef): () => void;     // and the same for the other two
export function finishPluginActivation(): void;               // area D calls it once, in a finally, after every enabled plugin
                                                               // has activated or failed (also when there is none to activate)
export function droppedKeysOf(pluginId: string): string[];    // keys a plugin screen asked for that the shell owns (D's row text)
```

### Task C1: feature registry, the `features` setting and the page hooks
**Model:** sonnet **Depends on:** none **Wave:** 1
**Files:**
- Create: `shared/features.ts`, `renderer/hooks/useFeatures.ts`, `renderer/utils/featureGate.ts`
- Modify: `shared/settings.ts` (only the lines below; this file also gets area B's theme edits, see the report),
  `renderer/hooks/useSettings.ts` (two exports at the end; nothing else)
- Test: `tests/features.test.ts`, `tests/featureGate.test.ts`, `tests/store/settings.test.ts` (add one `describe`)

**Interfaces:** Produces exactly the contract's `shared/features.ts` block, plus:
```ts
// renderer/hooks/useFeatures.ts
export function useFeature(id: FeatureId): boolean;
export function useFeatureOverrides(): [FeatureOverrides, (id: FeatureId, on: boolean) => void];
export interface FeatureFlags { tasks: boolean; resources: boolean; news: boolean; usage: boolean }
export function useFeatureFlags(): FeatureFlags;              // one object for components that gate several parts
// renderer/utils/featureGate.ts (pure)
export function featureFlags(o: FeatureOverrides): FeatureFlags;
export function withFeature(o: FeatureOverrides, id: FeatureId, on: boolean): FeatureOverrides;   // new object; drops the key when `on` equals the default
export function gateSources<T, S, N>(src: { tasks: readonly T[]; services: readonly S[]; news: readonly N[] }, f: FeatureFlags):
  { tasks: readonly T[]; services: readonly S[]; news: readonly N[] };     // [] for each part whose feature is off
// renderer/hooks/useSettings.ts
export const getSettingsSnapshot: () => Settings;            // store.getSnapshot().value
export const subscribeSettings: (cb: () => void) => () => void;
```

- [ ] Write `tests/features.test.ts`:
  - `FEATURES` ids are exactly `["tasks", "resources", "news", "usage", "community-plugins"]`; ids unique; every `dependsOn` id is a known id; no cycle (walk `dependsOn` from each id with a visited set).
  - `news` and `usage` have `dependsOn: ["resources"]`; `tasks` and `resources` have `[]`; the four are `stage: "stable", default: true` with no `owner` or `removeBy`.
  - `community-plugins`: `stage: "experimental"`, `default: false`, `owner: "Alec Reimel"`, `removeBy: "2027-06-30"`.
  - Expiry: `for (const f of FEATURES.filter((f) => f.stage === "experimental"))` expect `f.owner` non-empty, `f.removeBy` to match `/^\d{4}-\d{2}-\d{2}$/`, and `Date.parse(`${f.removeBy}T23:59:59Z`) >= Date.now()` with the message `${f.id} passed its removeBy date: promote it to stable or delete it`.
  - `isFeatureOn`: `("tasks", {})` true; `("community-plugins", {})` false; `("tasks", { tasks: false })` false; `("community-plugins", { "community-plugins": true })` true.
  - Review Focus 3: `const o = Object.freeze({ resources: false, news: true, usage: true })`; `isFeatureOn("news", o)` and `isFeatureOn("usage", o)` false; `isFeatureOn("news", { ...o, resources: true })` true; `featureRows(o)` row `news` is `{ on: false, value: true, blockedBy: "Resources" }` and row `resources` is `{ on: false, value: false, blockedBy: null }`; `o` still deep-equals the literal (frozen, so a write would throw).
  - `healFeatures`: `undefined`, `null`, `[]`, `"x"` give `{}`; `{ tasks: false, bogus: true, news: "no", usage: 1 }` gives `{ tasks: false }`.
  - `featureRows({})` keeps `FEATURES` order; `value` is the override or the default; `blockedBy` is the `name` of the first dependency that is off, else null.
- [ ] Write `tests/featureGate.test.ts`: `featureFlags({ resources: false })` is `{ tasks: true, resources: false, news: false, usage: false }`; `withFeature({}, "tasks", false)` is `{ tasks: false }`, `withFeature({ tasks: false }, "tasks", true)` is `{}`, `withFeature({ news: true }, "resources", false)` is `{ news: true, resources: false }` (an overridden dependent is kept); `gateSources` returns the input arrays (same identity) for parts that are on and `[]` for each part that is off.
- [ ] Add to `tests/store/settings.test.ts`: `defaultSettings().features` is `{}`; `healSettingsPatch({ features: { tasks: false, x: true } })` is `{ features: { tasks: false } }`; `healSettingsPatch({ features: "x" })` has no `features` key.
- [ ] Run `pnpm exec vitest run tests/features.test.ts tests/featureGate.test.ts tests/store/settings.test.ts`: fails.
- [ ] Implement `shared/features.ts` exactly as the contract. Descriptions, sentence case: tasks "A kanban board of your tasks, with the task feed on the dashboard."; resources "Your links, services and news, on their own screen."; news "Status and release news from the sources you pick."; usage "Usage meters and renewals for the services you pay for."; community-plugins "Browse and install plugins from the community list. Its downloads have not run against the live site yet.". `isFeatureOn` recurses on `dependsOn`. The page and main import only `shared/features.ts`; it imports nothing but `./collections/heal` (`isObject`).
- [ ] `shared/settings.ts`, area C's lines only: `import { healFeatures, type FeatureOverrides } from "./features";`; in `Settings` after `updateSkippedVersion` add `features: FeatureOverrides;   // shared/features.ts: the owner's overrides only; {} = every default`; in `defaultSettings()` add `features: {},`; at the end of `healSettingsPatch` add `if (isObject(raw.features)) out.features = healFeatures(raw.features);`. `updateSettings` compares by reference, so a new object is always a change, like `categoryCodes`.
- [ ] Implement the hooks and `featureGate.ts`. `useFeature(id)` is `isFeatureOn(id, useSetting("features")[0])`. The setter of `useFeatureOverrides` writes `withFeature(current, id, on)` through `useSetting("features")`.
- [ ] Run the three test files: pass.

### Task C2: the contribution registry (model, store, app definitions)
**Model:** sonnet **Depends on:** C1 **Wave:** 1 (starts after C1's `shared/features.ts` exists; disjoint files)
**Files:**
- Create: `renderer/shell/registry/registryModel.ts`, `renderer/shell/registry/appRegistry.ts`
- Modify: `renderer/apps/types.ts` (whole file, 12 lines), `renderer/apps/tasks/index.ts` (add `feature: "tasks"`),
  `renderer/apps/resources/index.ts` (add `feature: "resources"`; `feature: "usage"` on `resources.refresh` and
  `resources.add-service`, `feature: "news"` on `resources.refresh-news` and `resources.add-news-source`)
- Test: `tests/registry.test.ts` (rewrite), `tests/registryModel.test.ts`, `tests/appRegistry.test.ts`

`renderer/apps/registry.ts` is not touched here: it keeps `APPS` so the five readers compile until C3 removes it.

**Interfaces:** Consumes C1. Produces the contract's `appRegistry.ts` block with `PluginOwner` as the first argument, and:
```ts
// registryModel.ts (pure; imports React types only)
export const MAX_APPS = 20; export const MAX_APP_COMMANDS = 30; export const FALLBACK_ICON: IconName = "package";
export interface PluginScreenDef { name: string; icon: string; summary: string; component: ComponentType;
  commands?: readonly { id: string; label: string; keys?: readonly string[]; run: () => void }[] }
export interface PluginCommandDef { id: string; label: string; run: () => void }
export interface PluginCommand extends CommandSpec { pluginId: string; run: () => void }
export interface PluginSettingsSection { pluginId: string; title: string; component: ComponentType }
export interface PluginScreenEntry { owner: PluginOwner; seq: number; app: AppDefinition; droppedKeys: string[] }
export function toPluginApp(owner: PluginOwner, def: PluginScreenDef): { app: AppDefinition; droppedKeys: string[] };   // throws Error(owner-readable)
export function toPluginCommand(owner: PluginOwner, def: PluginCommandDef): PluginCommand;                              // throws
export function orderPluginScreens(entries: readonly PluginScreenEntry[]): AppDefinition[];
export function visibleApps(base: readonly AppDefinition[], dev: readonly AppDefinition[],
  featureOn: (id: FeatureId) => boolean, pluginScreens: readonly AppDefinition[]): AppDefinition[];
export function pluginHandlers(cmds: readonly { id: string; run?: () => void }[], onError: (id: string, e: unknown) => void): Record<string, () => void>;
// appRegistry.ts (store; module state, one version counter, snapshots cached per (version, features object))
export function subscribeApps(cb: () => void): () => void;   // registry changes and settings changes
export function isActivationFinished(): boolean; export function useActivationFinished(): boolean;
export function resetRegistry(): void;                       // tests only: empties everything, activation not finished
```

- [ ] Rewrite `tests/registry.test.ts` against the real apps: `BASE_APPS` ids `["dashboard", "projects", "tasks", "resources"]`, `DEV_APPS` `["styleguide"]`; `tasks.feature === "tasks"`, `resources.feature === "resources"`, dashboard and projects have none; `visibleApps(BASE_APPS, DEV_APPS, () => true, [])` ids `[...base, "styleguide"]`; with `(id) => id !== "tasks"` ids `["dashboard", "projects", "resources", "styleguide"]` and `goCommands(apps)` gives `go.resources` the accelerator `CmdOrCtrl+3`; with `isFeatureOn(id, { news: false })` the resources app's command ids are `["resources.refresh", "resources.add-service", "resources.add-link"]`, and with `{ resources: false }` there is no `resources` app; every base and dev id is in `RESERVED_PLUGIN_IDS` (area A's list). Keep the existing shape, prefix, duplicate-key and menu-limit tests, run over `visibleApps(BASE_APPS, DEV_APPS, () => true, [])`.
- [ ] Write `tests/registryModel.test.ts`:
  - `toPluginApp({ id: "hello", name: "Hello" }, { name: "Hello", icon: "nope", summary: "s", component: C, commands: [{ id: "say", label: "Say hi", keys: ["s"], run }, { id: "help", label: "Help", keys: ["?"], run }] })`: `app.id` `"hello"`, `app.plugin` `"hello"`, `app.icon` `"package"`, commands `hello.say` with `keys ["s"]` and `hello.help` with no keys, every command `group: "Hello"` and `menu: false`; `droppedKeys` `["?"]`.
  - Keys with a modifier (`"Ctrl+s"`) and a key repeated in the same screen are dropped too; a known icon (`"kanban"`) is kept.
  - Throws on: an empty or 61-character name or label, an empty summary, a command id that makes `${owner.id}.${id}` fail `COMMAND_ID`, a duplicate command id, 31 commands.
  - `toPluginCommand({ id: "hello", name: "Hello" }, { id: "ping", label: "Ping", run })`: `{ id: "hello.ping", group: "Hello", menu: false, pluginId: "hello" }`, no `keys`.
  - `orderPluginScreens`: owners `Zed` (seq 0) and `alpha` (seq 1) give `alpha` first (`localeCompare`, base sensitivity), equal names keep seq order.
  - `visibleApps(base, dev, on, [p])`: `[...base filtered, p, ...dev]`; a base app whose `feature` is off is gone; a command whose `feature` is off is gone; the result never exceeds `MAX_APPS` (plugin screens are cut, never base or dev).
  - `pluginHandlers([{ id: "a.x", run: () => { throw new Error("boom"); } }, { id: "a.y" }], onError)`: has only `a.x`; calling it does not throw and calls `onError("a.x", Error("boom"))`.
- [ ] Write `tests/appRegistry.test.ts` (no DOM; `resetRegistry()` in `beforeEach`): `getApps()` ids with the default settings are the five built-ins; `registerPluginScreen(owner, def)` adds `hello` before `styleguide` and changes `getApps()` identity; a second screen for the same owner throws `This plugin already has a screen.`; an id already in the list throws; the undo removes it and is safe to call twice; `droppedKeysOf("hello")` is `["?"]` while registered and `[]` after; `registerPluginCommand` and `registerSettingsSection` appear in the snapshots read by `usePluginCommands` and `usePluginSettingsSections` (read their snapshot getters) and leave on undo; a 31st global command for one plugin throws; `isActivationFinished()` is false until `finishPluginActivation()`, then true, and `subscribeApps` listeners hear it once.
- [ ] Run the three files: fail.
- [ ] Implement `types.ts` as the contract change above.
- [ ] Implement `registryModel.ts`. Decisions: the shell keys a plugin screen may not use are every `keys` entry of `SHELL_COMMANDS`, compared lower case; plain keys only (`useShortcuts` ignores Ctrl, Alt and Meta chords anyway); validation messages are owner-readable and name the plugin (`"Hello: a command id must use letters, digits and dashes."`).
- [ ] Implement `appRegistry.ts`: `getApps()` is `visibleApps(BASE_APPS, DEV_APPS, (id) => isFeatureOn(id, getSettingsSnapshot().features), orderPluginScreens(entries))`, cached until the version or the features object changes, so `useSyncExternalStore` gets a stable snapshot. `subscribeApps` subscribes to the registry listeners and `subscribeSettings`. Plugin screens count against `MAX_APPS - BASE_APPS.length - DEV_APPS.length` at registration (refused with `Project Ops has no room for another screen.`).
- [ ] Run the three files: pass.

### Task C3: the shell reads the registry
**Model:** sonnet **Depends on:** C2 **Wave:** 2
**Files:**
- Create: `renderer/shell/registry/usePluginHandlers.ts`
- Modify: `renderer/apps/registry.ts` (delete `APPS`), `renderer/shell/AppShell.tsx` (lines 3, 59-61, 82-99, 110-112),
  `renderer/shell/AppMenu.tsx` (lines 4, 30), `renderer/shell/useShellNav.ts` (lines 2, 8-9, 16, 34),
  `renderer/shell/useShellCommands.ts` (lines 3, 42-43, 54-56), `renderer/shell/useShellEvents.ts` (line 20),
  `renderer/shell/router.ts` (append), `renderer/shell/commandTable.ts` (line 5-7), `renderer/shell/ErrorBoundary.tsx`,
  `renderer/shell/SidebarActions.tsx`
- Test: `tests/router.test.ts`, `tests/commandTable.test.ts`

**Interfaces:** Consumes C2. Produces:
```ts
// router.ts
export function routeFor(route: Route, appIds: readonly string[]): Route;   // an app route whose id is gone -> homeRoute
export function holdsLink(link: DeepLink, appIds: readonly string[], ready: { settings: boolean; plugins: boolean }): boolean;
// commandTable.ts
export function activeCommands(app: AppDefinition | null, apps: readonly AppDefinition[], extra?: readonly CommandSpec[]): CommandSpec[];
// ErrorBoundary.tsx: new optional prop, used by C8 for plugin settings sections
fallback?: (error: Error, reload: () => void) => ReactNode;
```

- [ ] Tests first. `router.test.ts`: `routeFor({ view: "app", appId: "gone", recordId: "r" }, IDS)` is `home`; a known app route and `{ view: "settings" }` come back as the same object. `holdsLink({ view: "app", appId: "hello" }, IDS, { settings: true, plugins: false })` true; with `plugins: true` false; a known `appId` with `plugins: false` false; any link with `settings: false` true; `{ view: "home" }` with both ready false. `commandTable.test.ts`: `activeCommands(null, apps, [cmd])` ends with `cmd`; without `extra` it is unchanged.
- [ ] Run `pnpm exec vitest run tests/router.test.ts tests/commandTable.test.ts`: fail. Implement `routeFor`, `holdsLink` and the `extra` parameter: pass.
- [ ] `useShellNav.ts`: the reducer reads `getApps().map((a) => a.id)` at each call, not a module constant. It also calls `useApps()`; the returned `route` is `routeFor(route, ids)`, and an effect dispatches `{ type: "home" }` when that differs from the stored route (a feature switched off while its screen shows; no leave prompt, since the screen is already gone). The initial state stays `homeRoute(ids)`.
- [ ] `useShellEvents.ts`: a deep link for which `holdsLink(link, ids, { settings: useSettingsLoaded(), plugins: useActivationFinished() })` is true is kept in a ref (a newer link replaces it); an effect on `[ids, settingsLoaded, activationFinished]` navigates to it once it no longer holds. An id still unknown then goes to the first screen through `routerReducer`, as today.
- [ ] `useShellCommands.ts`: take `apps: readonly AppDefinition[]` in `Options`; the go-handler effect and the `menu:set-context` effect depend on `apps`, so the native menu is told again whenever the registry changes.
- [ ] `AppShell.tsx`: `const apps = useApps(); const pluginCommands = usePluginCommands();` replace every `APPS`; `commands = activeCommands(app, apps, pluginCommands)`; pass `apps` to `useShellCommands`, `Sidebar` and `SidebarActions`; call `usePluginHandlers(registry, app, pluginCommands, toasts.push)`. `logError` prefixes the plugin id when `app?.plugin` is set. The existing per-screen `ErrorBoundary` (reset by app id) is the plugin screen's own boundary; `<Screen />` inside `Suspense` takes a plain component as well as a lazy one.
- [ ] `usePluginHandlers.ts`: one effect registers `pluginHandlers([...(app?.plugin ? app.commands ?? [] : []), ...pluginCommands], onError)` with `registry.register` and returns its undo. `onError` toasts `"<label> failed: <message>"` and writes the log. Built-in app commands never carry `run`, so this layer is plugin-only.
- [ ] `AppMenu.tsx`: `menuContext(activeApp, useApps())`.
- [ ] `SidebarActions.tsx`: new prop `appIds: readonly string[]`; render only the actions whose `appId` is in it (New task leaves with the Tasks screen).
- [ ] `ErrorBoundary.tsx`: when `fallback` is given, render `fallback(error, reload)` instead of the full-screen `Fallback`.
- [ ] `renderer/apps/registry.ts`: remove the `APPS` export and its comment line; `grep -rn "APPS\b" renderer tests` finds only `BASE_APPS` and `DEV_APPS`.
- [ ] Run `pnpm exec vitest run tests/router.test.ts tests/commandTable.test.ts tests/registry.test.ts`: pass.

### Task C4: gating on the dashboard and the projects screen
**Model:** sonnet **Depends on:** C1 **Wave:** 2
**Files:**
- Modify: `renderer/apps/dashboard/useAttention.ts`, `renderer/apps/dashboard/DashboardApp.tsx` (lines 44-53, 87-125),
  `renderer/apps/dashboard/plate/SituationBoard.tsx`, `renderer/apps/dashboard/plate/PlateReadouts.tsx`,
  `renderer/apps/projects/ProjectsApp.tsx` (lines 42-43), `renderer/apps/projects/dossier/ProjectDossier.tsx` (line 85)

**Interfaces:** Consumes `useFeatureFlags`, `gateSources` (C1). `useAttention(now)` keeps its signature; `SituationBoard` and `PlateReadouts` take `tasks: { open: number; overdue: number } | null` (null = the Tasks feature is off).

- [ ] `useAttention.ts`: `const f = useFeatureFlags(); const src = gateSources({ tasks, services, news: feed.items }, f);` and use `src.*` for `tasksIntel`, `newsAttention` and `usageAttention`. With every list empty the existing models already add no row, so no model changes (their tests in `tests/apps/intelModel.test.ts` and `usageAttention.test.ts` cover the empty input). The dashboard and the sidebar badges both read this hook, so both are gated here.
- [ ] `PlateReadouts.tsx`: render the Tasks and Overdue readouts only when `tasks` is not null. `SituationBoard.tsx`: pass `tasks` on; with `tasks` null render no `TaskFeed` and give `ActivityPanel` `span={12}`.
- [ ] `DashboardApp.tsx`: `const f = useFeatureFlags();` `openTasks` is `undefined` when `!f.tasks` (no count on the large cards); `tasks={f.tasks ? taskStats : null}`; `news` is `f.news ? <NewsPreview …/> : null`; `resources` is `f.resources ? <ResourcesTeaser …/> : null`; in the no-projects branch `TaskFeed` only with `f.tasks`, and the `Mosaic` only when one of the three is on. Line 114's `openTasks` follows.
- [ ] `ProjectsApp.tsx`: `openTasks` is `undefined` when `!useFeature("tasks")` (`hasCardDetails` then ignores it). `ProjectDossier.tsx`: `{tasksOn && <ProjectTasksCell projectId={p.id} />}`.
- [ ] Check: `pnpm exec vitest run tests/apps/intelModel.test.ts tests/apps/usageAttention.test.ts` pass (unchanged).

### Task C5: gating on the Resources screen
**Model:** sonnet **Depends on:** C1 **Wave:** 2
**Files:**
- Modify: `renderer/apps/resources/ResourcesApp.tsx` (lines 28-58, 101-129), `renderer/apps/resources/ResourcesPlate.tsx`,
  `renderer/apps/resources/news/useNewsWiring.tsx` (signature and lines 19-22)

**Interfaces:** `useNewsWiring(on: boolean)`; `ResourcesPlate` gains `usage: boolean`.

- [ ] `useNewsWiring(on)`: register the two news handlers only when `on` (the commands themselves are already hidden by their `feature` tag, C2; the handlers must go too, since a stale palette list calls by id).
- [ ] `ResourcesPlate.tsx`: with `usage` false render the header only (name, as-of, serial, barcode): no readouts, no refresh footer.
- [ ] `ResourcesApp.tsx`: `const f = useFeatureFlags();` the usage handlers (`resources.refresh`, `resources.add-service`) only with `f.usage`; `useTitleInfo` count only with `f.usage`; the `empty` cell, `UsagePanel`, `RenewalsPanel` and the `ServiceDialog` only with `f.usage`; `NewsSection` and both news dialogs only with `f.news`. With both off the `Mosaic` holds only `ResourceLinks`: the links board alone, under the plate header. The loading spinner waits on `status` only when `f.usage` (the links board must not wait for services it does not show).
- [ ] No pure logic changes; `pnpm exec vitest run tests/apps/resourcesModel.test.ts tests/apps/newsSectionModel.test.ts` pass (unchanged).

### Task C6: gating in the shell footer and the sidebar badges
**Model:** haiku **Depends on:** C1 **Wave:** 2
**Files:**
- Modify: `renderer/shell/useNavBadges.ts`, `renderer/shell/ShellNewsStrip.tsx` (lines 15-24),
  `renderer/shell/footer/useRefreshAll.ts`, `renderer/shell/footer/footerModel.ts` (lines 37, 50-57)
- Test: `tests/footerModel.test.ts`

**Interfaces:** `RefreshTimes` becomes `{ projects: number | null; usage?: number | null; news?: number | null }` (a missing part is a feature that is off).

- [ ] Test first in `tests/footerModel.test.ts`: `lastRefreshed({ projects: 1000 }, false, now)` has the title `Projects: …` with no `Usage` or `News` part, and its label uses only the projects time; an existing case with all three keys is unchanged.
- [ ] Run it: fails. In `lastRefreshed`, take the parts as the `PART_LABEL` keys present in `times` (`k in times`): pass.
- [ ] `useRefreshAll.ts`: `const f = useFeatureFlags();` call `refreshUsage(null)` only with `f.usage` and `refreshNews(null)` only with `f.news`; `running` counts a part only when it is on; `times` leaves out the parts that are off.
- [ ] `useNavBadges.ts`: pass `gateSources(…, useFeatureFlags())`'s `services` and `news` to `navBadges` (the attention list is already gated in `useAttention`, C4). `navBadges.ts` itself is unchanged: a removed screen's badge has no link to sit on.
- [ ] `ShellNewsStrip.tsx`: `useNewsStripModel` returns null when `!useFeature("news")`.
- [ ] Run `pnpm exec vitest run tests/footerModel.test.ts tests/navBadges.test.ts`: pass.

### Task C7: main stops the news and usage schedules while their feature is off
**Model:** sonnet **Depends on:** C1 **Wave:** 2
**Files:**
- Modify: `electron/features/news/newsRunCore.ts` (append), `electron/features/news/newsRun.ts` (lines 40, 179-180, 197-203),
  `electron/features/usageCore.ts` (append), `electron/features/usageRun.ts` (lines 40, 168-169, 182, 187-190)
- Test: `tests/main/newsRunCore.test.ts`, `tests/main/usageCore.test.ts`

**Interfaces:**
```ts
// newsRunCore.ts
export function newsScheduleMinutes(s: Pick<Settings, "newsRefreshMinutes" | "features">): number;   // 0 while news is off
// usageCore.ts
export function usageScheduleHours(s: Pick<Settings, "usageRefreshHours" | "features">): number;    // 0 while usage is off
```
- [ ] Tests first: `newsScheduleMinutes({ newsRefreshMinutes: 30, features: {} })` 30; `{ …, features: { news: false } }` 0; `{ …, features: { resources: false } }` 0 (the dependency); `{ newsRefreshMinutes: 0, features: {} }` 0. The same four for `usageScheduleHours` with `usage` and 6. Plus `shouldRunNews(null, newsScheduleMinutes({ newsRefreshMinutes: 30, features: { news: false } }), 100, 1)` false.
- [ ] Run `pnpm exec vitest run tests/main/newsRunCore.test.ts tests/main/usageCore.test.ts`: fail. Implement both with `isFeatureOn`: pass.
- [ ] `newsRun.ts` and `usageRun.ts`: every read of `newsRefreshMinutes` / `usageRefreshHours` (the `schedule()` helper, `tick`, `initX` and the `onSettingsChanged` listener) goes through the new function. Effect: while off, `nextRunAt` is null (the page shows "off"), a tick never starts a run, and switching the feature on again sets `nextRunAt` from the same listener, so the schedule resumes without a restart. The timers keep running (a no-op tick), the handlers stay, a refresh already running finishes. No `invalidate` on switch-off: a running refresh writes data the owner will see again when the feature returns.

### Task C8: Settings > Features, the Plugins slot and plugin settings sections
**Model:** sonnet **Depends on:** C1, C3 (the `fallback` prop), D's `renderer/settings/PluginsSection.tsx` **Wave:** 3
**Files:**
- Create: `renderer/settings/FeaturesSection.tsx`
- Modify: `renderer/settings/SettingsScreen.tsx` (lines 1-10 imports, 24-37 body)

Read first: `renderer/apps/styleguide/entries/components/Switch.tsx`, `Field.tsx`, `Badge.tsx`, `SectionHead.tsx`, and `renderer/settings/NewsSection.tsx` for the section shape.

- [ ] `FeaturesSection.tsx`: `SettingsSection id="set-features" title="Features"`. `const [overrides, setFeature] = useFeatureOverrides(); const rows = featureRows(overrides);` Stable rows first: per row a `Field label={def.name} hint={blockedBy ? `${def.description} Needs ${blockedBy}.` : def.description}` holding `Switch label={def.name} checked={on} disabled={blockedBy !== null} onChange={(v) => setFeature(def.id, v)}`. A blocked switch shows off (`on`), and its stored `value` comes back when the dependency does. Then, when any experimental row exists, an `h3 className="kicker"` "Experimental", one line `p.hint` ("Experimental features are new and may change or go away."), and the same row with `Badge` "Experimental" beside the label. No new pure module: `featureRows` and `withFeature` (C1) hold the logic and are tested there. No new common component.
- [ ] `SettingsScreen.tsx`, one edit for both slots: order `ProjectsSection`, `AppearanceSection`, `FeaturesSection`, `PluginsSection` (area D's file, a named export `PluginsSection`), `{newsOn && <NewsSection />}` with `const newsOn = useFeature("news")`, `BehaviourSection`, `DataSection`, `AboutSection`, then `usePluginSettingsSections().map((s) => …)`. Each plugin section is `<ErrorBoundary key={`${s.pluginId}:${s.title}`} resetKey={s.pluginId} onError={log} fallback={(e, reload) => <p className="hint">… <Button variant="link" onClick={reload}>Try again</Button></p>}>` around `<SettingsSection id={`set-plugin-${s.pluginId}-${i}`} title={s.title}><s.component /></SettingsSection>`; the fallback text is "This section stopped working: <message>. Your saved data is not affected." and `onError` writes `log:write` with the plugin id.
- [ ] Capture to check: `node scripts/capture.mjs --out /tmp/features.png --link project-ops://settings --delay 4000 --eval 'document.querySelector("[aria-labelledby=set-features]").scrollIntoView(); document.querySelectorAll("[aria-labelledby=set-features] [role=switch]").length'` (expect 5); again with `--seed-light`.

### Wave summary for area C

| Wave | Task | Owns |
| --- | --- | --- |
| 1 | C1 | `shared/features.ts`, `shared/settings.ts` (C's lines), `renderer/hooks/useFeatures.ts`, `renderer/hooks/useSettings.ts`, `renderer/utils/featureGate.ts`, tests |
| 1 (after C1) | C2 | `renderer/shell/registry/{registryModel,appRegistry}.ts`, `renderer/apps/types.ts`, `renderer/apps/{tasks,resources}/index.ts`, tests |
| 2 | C3 | shell readers, router, commandTable, ErrorBoundary, SidebarActions, `apps/registry.ts`, `registry/usePluginHandlers.ts` |
| 2 | C4 | dashboard and projects gating |
| 2 | C5 | resources gating |
| 2 | C6 | footer, strip, badges |
| 2 | C7 | main schedules |
| 3 | C8 | `FeaturesSection.tsx`, `SettingsScreen.tsx` |

## Area D: plugin runtime, Settings > Plugins, e2e and docs

Owns the page side of plugins: the hooks, the runtime that imports and activates code plugins, `plugin-api/index.d.ts`, Settings > Plugins, the fixture plugin, the e2e spec and every doc. Main, `shared/plugins/*`, themes and the registry store are other areas'; this area calls them through the Shared contract plus the additions listed at the end of this section ("Contract additions D needs").

Decisions made here, binding on every D task:

- **How the runtime reaches the shell.** `toast`, `confirm` and `navigate` live in React state inside `AppShell` (`useToasts`, `useConfirm`, `useShellNav`), so they exist only under `ShellProvider`. The runtime gets them through one component, `<PluginHost />`, rendered once inside `ShellProvider` (after `{confirm.node}` in `AppShell.tsx`). It calls `useShell()`, keeps the latest api in `useLatest`, and starts the runner once in an effect with a `ShellBridge` whose methods read that ref, so the runner never holds a stale closure. The runner is stopped (every plugin deactivated) when `PluginHost` unmounts. Area C owns `AppShell.tsx` and adds that one line.
- **`ctx.shell.navigate`** takes `"home" | "settings" | { app: string; record?: string }` and returns `Promise<boolean>` (the router's `RouterAction` is internal and stays out of the API).
- **`ctx.projects` / `ctx.tasks`:** `list(): Promise<ProjectView[]>` is `window.app.invoke("projects:list")`; `onChange(cb)` is `window.app.on("projects:changed", cb)` (the push already carries the list), and its unsubscribe goes on the plugin's disposer stack. Same for tasks. No hook file changes.
- **`ctx.ui`** (14 components, 18 names): `Button`, `IconButton`, `Icon`, `Badge`, `Card`, `CardHeader`, `CardBody`, `CardFooter`, `EmptyState`, `Field`, `TextField`, `TextArea`, `Switch`, `Checkbox`, `Dropdown`, `SectionHead`, `Toolbar`, `Spinner`. Dialogs, popovers, `FormDialog` and the instruments are not API in v1 (they carry focus traps and layer rules a plugin would misuse). `ICON_NAMES` is exposed as `ctx.ui.iconNames` so a plugin can check a name.
- **Typings are tied to the code:** `renderer/plugins/context.ts` builds `ctx` with `satisfies PluginContext`, importing the type from `plugin-api/index.d.ts`. The `.d.ts` is self-contained (it imports only `react` types and declares its own `PluginProject` and `PluginTask` subsets of `ProjectView` and `TaskView`), and `tests/plugins/pluginApi.types.test.ts` asserts at compile time that `ProjectView` is assignable to `PluginProject` and `TaskView` to `PluginTask`.
- **Error boundaries:** the context factory wraps every registered `component` (screen and settings section) in `PluginBoundary` before handing it to the registry, so area C renders plugin components without knowing about plugins. The boundary shows "<Plugin name> stopped working: <message>" with a Reload button, logs through `log:write`, and does not disable the plugin.
- **Screen icons:** `icon` must be in `ICON_NAMES`; anything else becomes `code`. No new icon.
- **Module address:** `pluginModuleUrl(id, stamp)` = `project-ops-app://plugins/<id>/main.js?v=<stamp>`, `stamp` = `PluginView.installedAt` (see contract additions). Loaded with `import(/* @vite-ignore */ url)` so Vite leaves it alone. `styles.css` is a `<link rel="stylesheet" data-plugin="<id>">` appended to `<head>` before `activate` and removed on stop; a 404 on the stylesheet is not an error (the file is optional). The spike (D2) may swap the URL builder for the same-origin fallback; nothing else changes.

### Task D1: plugin hooks and the runtime model
**Model:** sonnet **Depends on:** wave 1 (`shared/plugins/view.ts`, `shared/plugins/manifest.ts`, `shared/ipc/plugins.ts`) **Wave:** 2
**Files:** Create `renderer/hooks/usePlugins.ts`, `renderer/plugins/runtimeModel.ts`, `renderer/plugins/runtimeStore.ts`. Test `tests/plugins/runtimeModel.test.ts`, `tests/plugins/runtimeStore.test.ts`.
**Interfaces:** Consumes `PluginView`, `PluginsState`, `PluginThemeView`, `CommunityPluginView`, `PLUGIN_LIMITS.errorText`, the `plugins:*` channels. Produces:
```ts
// renderer/hooks/usePlugins.ts (three pushStores on "plugins:changed"; the event carries null, so each push triggers store.reload())
export function usePlugins(): { plugins: PluginView[]; status: "loading" | "ready" | "error"; error: string | null };
export function usePluginThemes(): PluginThemeView[];
export function usePluginsState(): PluginsState;               // initial { restricted: true, safeMode: false }
export const pluginStores: { list: PushStore<PluginView[]>; state: PushStore<PluginsState> };   // the runner subscribes
export const pluginsApi: {
  setRestricted(on: boolean): Promise<PluginsState>;           // sets the state store from the result
  setEnabled(id: string, on: boolean): Promise<void>; installFolder(): Promise<{ id: string; name: string } | null>;
  remove(id: string): Promise<void>; openFolder(): Promise<void>; openAuthor(id: string): Promise<void>;
  community(): Promise<CommunityPluginView[]>; communityInstall(id: string): Promise<void>;
  dataGet(id: string): Promise<unknown>; dataSet(id: string, value: unknown): Promise<void>;
  activation(id: string, report: ActivationReport, message: string): Promise<void>; };
// renderer/plugins/runtimeModel.ts (pure)
export interface Disposers { add(fn: () => void): () => void; disposeAll(): string[]; readonly closed: boolean }  // returns error messages
export function createDisposers(): Disposers;
export function shouldRun(v: PluginView, s: PluginsState): boolean;
export function runList(list: readonly PluginView[], s: PluginsState): { id: string; stamp: number }[];   // sorted by id
export function planChanges(running: readonly { id: string; stamp: number }[], wanted: readonly { id: string; stamp: number }[]): { stop: string[]; start: string[] };
export function withTimeout<T>(p: Promise<T>, ms: number, message: string): Promise<T>;
export const ACTIVATE_TIMEOUT_MS = 10_000;
export function failureText(e: unknown): string;               // errorMessage, line breaks stripped, capped at PLUGIN_LIMITS.errorText
export function pluginModuleUrl(id: string, stamp: number): string;
export function pluginStylesUrl(id: string): string;
export function screenIcon(name: unknown): IconName;           // ICON_NAMES member or "code"
// renderer/plugins/runtimeStore.ts (tiny external store, no React import except useSyncExternalStore in one hook)
export type RunStatus = { phase: "starting" } | { phase: "active"; ms: number; droppedKeys: string[] } | { phase: "failed"; error: string };
export function setRunStatus(id: string, s: RunStatus | null): void;
export function useRunStatus(): Readonly<Record<string, RunStatus>>;
export function getRunStatus(): Readonly<Record<string, RunStatus>>;
```
- [ ] Write `tests/plugins/runtimeModel.test.ts` (Review Focus 4, model half):
  - `"disposeAll runs every disposer in reverse order, once"`: add a, b, c; `disposeAll()`; calls `["c","b","a"]`; a second `disposeAll()` calls nothing.
  - `"a disposer that throws does not stop the others"`: b throws `"boom"`; a and c still run; `disposeAll()` returns `["boom"]`.
  - `"add after close runs the function at once"`: after `disposeAll()`, `add(fn)` calls `fn` immediately and `closed` is true (a late `activate` that resolves after its timeout leaves nothing behind).
  - `"the returned undo removes one disposer"`: undo b, then `disposeAll()` calls `["c","a"]`; calling undo twice is harmless.
  - `"shouldRun"` table: code + enabled + state ok + restricted false + safeMode false → true; each of data kind, disabled, `state: "damaged" | "needs-app" | "needs-api"`, `restricted: true`, `safeMode: true` → false.
  - `"runList sorts by id"`: views `zeta`, `alpha` → `[{id:"alpha"},{id:"zeta"}]` with their `installedAt` as stamp.
  - `"planChanges"`: running `[a@1,b@1]`, wanted `[b@2,c@1]` → `{ stop: ["a","b"], start: ["b","c"] }` (an update stops and restarts); identical lists → both empty; `start` keeps id order.
  - `"withTimeout rejects after 10 s"` with `vi.useFakeTimers()`: a never-settling promise, advance 9999 ms → pending, advance 1 ms → rejects with `"This plugin took longer than 10 seconds to start, so it was stopped."`; a promise that resolves first resolves and clears the timer.
  - `"failureText caps at 500 and strips line breaks"`; a thrown non-Error string gives that string.
  - `"pluginModuleUrl"`: `("hello", 1700000000000)` → `"project-ops-app://plugins/hello/main.js?v=1700000000000"`.
  - `"screenIcon falls back to code"` for `"nope"`, `42`, `undefined`; keeps `"board"`.
- [ ] `tests/plugins/runtimeStore.test.ts`: set, overwrite, `null` deletes, snapshot identity changes only on a change.
- [ ] Run `pnpm exec vitest run tests/plugins/runtimeModel.test.ts tests/plugins/runtimeStore.test.ts`; both fail (no module).
- [ ] Implement. `usePlugins.ts` follows `useNews.ts`: `createPushStore({ load: () => window.app.invoke("plugins:list"), subscribe: (onPush) => window.app.on("plugins:changed", () => void store.reload()), initial: [] })`; the `onPush` argument is unused because the push carries `null`. Themes and state the same way.
- [ ] Run the two test files; pass.

### Task D2: spike, import a module from the plugins host
**Model:** sonnet **Depends on:** area A's serving function, the CSP change and the dev-time scheme registration, plus the plugin store, scan and `plugins_restricted` (whatever A task ids land those) **Wave:** 3
**Files:** none in the repository. Scratch only: `$S=/tmp/claude-1000/<session>/scratchpad/spike` (profile, plugin folder, a node script). Writes a report to the coordinator.
**Interfaces:** Consumes A's `servableFile` behaviour and the `plugins` / `meta` tables. Produces the verdict "second host works" or "fallback", which D3's `pluginModuleUrl` follows.
- [ ] Build: `pnpm exec vite build --configLoader runner && pnpm build:electron`.
- [ ] Profile: `node scripts/capture-seed.mjs $S/profile`; create `$S/profile/plugins/spike/manifest.json` (`{"manifestVersion":1,"id":"spike","name":"Spike","version":"1.0.0","minAppVersion":"0.13.0","apiVersion":1,"renderer":"main.js"}`), `main.js` (`export const answer = 42; export function activate() {}`) and `styles.css` (`:root{}`).
- [ ] First run creates the database and the scan inserts the row: `node scripts/capture.mjs --profile $S/profile --out $S/0.png --delay 3000`.
- [ ] Unlock with a scratch script run as `node $S/unlock.mjs $S/profile/project-ops.db`: `node:sqlite` `DatabaseSync`, `INSERT OR REPLACE INTO meta(key, value) VALUES ('plugins_restricted', '0')`, `UPDATE plugins SET enabled = 1 WHERE id = 'spike'`. (Node 24 has `node:sqlite` without a flag.)
- [ ] Built app: `node scripts/capture.mjs --profile $S/profile --out $S/1.png --eval 'import("project-ops-app://plugins/spike/main.js?v=1").then(m => "ok " + m.answer, e => "fail " + e.message)'`. Pass: `[eval] ok 42`. Then the stylesheet: an eval that appends a `<link>` and resolves `"css ok"` on `load`, `"css fail"` on `error`.
- [ ] Negative: set `plugins_restricted` back to `'1'`, same eval; pass: `[eval] fail ...` (A's 404).
- [ ] Dev: `APP_DEV_PORT=5199 pnpm exec vite --configLoader runner` in the background (port 5199, `strictPort`), then `VITE_DEV_SERVER_URL=http://localhost:5199 node scripts/capture.mjs --profile $S/profile --out $S/2.png --eval '<same import>'` (capture passes the environment through; main then uses the dev CSP and A's plugins-only handler). Pass: `[eval] ok 42`. Stop Vite afterwards.
- [ ] If an `[eval]` import is refused for a reason that is not the module host (the capture's `executeJavaScript` world), repeat it from a one-line `<script type="module">` injected by the eval instead.
- [ ] Report: which runs passed, the console error text of any failure, and the scheme privileges A used. **If the second host fails**, the fallback is: A serves `project-ops-app://renderer/@plugins/<id>/<file>` from `appServe.ts`'s host branch with the same checks (and drops the `plugins` host from `buildCsp`, since `'self'` covers it); D3 changes only `pluginModuleUrl`/`pluginStylesUrl` to that path and makes `shouldRunCode()` false when `location.protocol` is `http:` (Vite), and D4 shows "Plugins that run code load only in a built app, not under the dev server." when that is so. The coordinator tells the owner which variant was built.

### Task D3: the runner, the loader, the context and the API typings
**Model:** sonnet **Depends on:** D1; area C's `appRegistry.ts` (contract plus the additions below); D2's verdict only for `pluginModuleUrl` **Wave:** 3
**Files:** Create `renderer/plugins/runner.ts` (no React, no `window`; everything injected), `renderer/plugins/loader.ts` (`import()` and the `<link>`), `renderer/plugins/context.ts` (the `ctx` factory), `renderer/plugins/uiKit.ts` (the `ctx.ui` object), `renderer/plugins/PluginBoundary.tsx`, `renderer/plugins/PluginHost.tsx`, `plugin-api/index.d.ts`, `plugin-api/README.md` (three lines: what this is, the API version, link to the guide). Test `tests/plugins/runner.test.ts`, `tests/plugins/pluginApi.types.test.ts`.
**Interfaces:** Consumes D1's exports; `registerPluginScreen`, `registerPluginCommand`, `registerSettingsSection`, `setPluginsSettled` from `renderer/shell/registry/appRegistry.ts`; `useShell`. Produces:
```ts
// runner.ts
export interface PluginModule { activate(ctx: unknown): unknown; deactivate?(): unknown }
export interface RunnerDeps {
  load(id: string, stamp: number): Promise<PluginModule>;          // loader.ts
  unloadStyles(id: string): void;
  makeContext(view: PluginView, disposers: Disposers, notes: { droppedKeys: string[] }): unknown;   // context.ts
  report(id: string, r: ActivationReport, message: string): Promise<void>;   // pluginsApi.activation
  status(id: string, s: RunStatus | null): void;                    // setRunStatus
  settled(): void;                                                  // setPluginsSettled, once
  now(): number; timeoutMs: number; log(message: string): void;
}
export interface Runner { update(list: readonly PluginView[], state: PluginsState): void; stopAll(): Promise<void> }
export function createRunner(deps: RunnerDeps): Runner;
// context.ts
export interface ShellBridge { toast(kind: "info" | "success" | "error", message: string): void;
  confirm(o: { title: string; body?: string; confirmLabel: string; danger?: boolean }): Promise<boolean>;
  navigate(to: "home" | "settings" | { app: string; record?: string }): Promise<boolean> }
export function createContextFactory(shell: ShellBridge): RunnerDeps["makeContext"];
// PluginHost.tsx: export function PluginHost(): null   (rendered once inside ShellProvider)
```
- [ ] Write `tests/plugins/runner.test.ts` with fake deps (a `load` that returns scripted modules, a recorded `report`, fake timers), Review Focus 4, runtime half:
  - `"activates in id order, one at a time"`: list `b`, `a`, both runnable; `a`'s activate awaits a deferred; `b`'s `load` is not called until it resolves; reports `["a:start","a:ok","b:start","b:ok"]`.
  - `"activate that throws: undone, reported, next still runs"`: `a` registers two things through `ctx` (fake disposers that record), then throws `"bad"`; both disposers ran, report `a:failed:"bad"`, status `{ phase: "failed", error: "bad" }`, `b` reports `ok`.
  - `"activate that rejects"`: same as above with a rejected promise.
  - `"activate that never resolves: stopped at 10 s"`: advance `10_000`; report `failed` with the timeout text, disposers ran, `b` then starts; resolving the stale promise later and calling a stored `ctx` register afterwards leaves nothing registered (disposer `closed`).
  - `"deactivate is called on stop and its error does not block disposal"`.
  - `"disable stops it without a restart"`: `update` with `a` enabled, then with `a.enabled = false`; `deactivate` called, disposers ran, `unloadStyles("a")`, status `null`, no `failed` report.
  - `"update with a new installedAt stops and restarts with the new stamp"`: `load` called with stamps `1` then `2`.
  - `"restricted on stops every code plugin"`, `"safe mode starts nothing"`.
  - `"settled is called once, after the first pass"`: with two plugins, `settled` fires after the second reports; with an empty list or restricted on, it fires on the first `update`; later updates never call it again.
  - `"a load failure (404, syntax error) is a failed activation"`.
  - `"an update that arrives mid-activation waits"`: the second `update` is applied after the running activation ends, never in parallel.
  - `"one screen per plugin"`: through the real `createContextFactory` with a fake registry module (`vi.mock("../../renderer/shell/registry/appRegistry")`), a second `ctx.screens.register` throws `"A plugin can add one screen in this version."` and registers nothing.
- [ ] `tests/plugins/pluginApi.types.test.ts`: compile-time assignability (`const p: PluginProject = view as ProjectView`), plus one runtime `expect(true)` so vitest counts it. It also imports `uiKit.ts`'s type only and asserts `keyof PluginContext["ui"]` equals the 18 names plus `iconNames` (a type-level equality helper).
- [ ] Run `pnpm exec vitest run tests/plugins/runner.test.ts tests/plugins/pluginApi.types.test.ts`; fail.
- [ ] Implement `runner.ts`. State per running plugin: `{ id, stamp, module, disposers }`. `update` stores the latest `(list, state)` and kicks one serial loop: `while (dirty) { dirty = false; const { stop, start } = planChanges(running, runList(list, state)); stop each (deactivate in try, disposeAll, unloadStyles, status null); start each: status starting, report start, t0 = now(), load, makeContext, withTimeout(Promise.resolve(module.activate(ctx)), timeoutMs, …), on ok report ok + status active { ms, droppedKeys }, on error disposeAll + unloadStyles + report failed + status failed }`; after the first loop iteration that consumed a list whose store status was not `loading`, call `settled()` once. `report` failures are logged, never thrown. Main disables the plugin on `failed` (contract addition) and pushes; the loop then sees it not wanted and does nothing more.
- [ ] Implement `context.ts`: `ctx.plugin = { id, version }`, `ctx.app = { version: CREDITS.version, apiVersion: PLUGIN_API_VERSION }` (`renderer/utils/credits.ts`), `ctx.React` (the module namespace from `import * as React from "react"`), `ctx.ui` from `uiKit.ts`; every `register` wraps the component in `PluginBoundary`, maps commands to the registry shapes, pushes the registry's undo onto `disposers` and returns that undo; `screens.register` records `droppedKeys` into `notes`; `data.load = () => pluginsApi.dataGet(id)`, `data.save = (v) => pluginsApi.dataSet(id, v)`; `shell` maps to the bridge; `projects`/`tasks` as decided above; `onDispose(fn)` = `disposers.add(fn)`. Every `ctx` function checks `disposers.closed` first and throws `"This plugin has been stopped."` when set.
- [ ] Implement `loader.ts` (`import(/* @vite-ignore */ pluginModuleUrl(id, stamp))`; reject unless the namespace has a function `activate`, with "main.js does not export an activate function."), `PluginBoundary.tsx` (class boundary with `resetKey`; compact fallback using `EmptyState` and `Button`), `PluginHost.tsx` (`useShell`, `useLatest`, one effect: `createRunner`, subscribe to `pluginStores.list` and `pluginStores.state`, call `runner.update` on each change, `stopAll` on unmount).
- [ ] Write `plugin-api/index.d.ts`: `PluginContext`, `PluginScreen`, `PluginScreenCommand { id; label; keys?: string[]; run(): void }`, `PluginCommand { id; label; run(): void }`, `PluginSettingsSection`, `PluginProject`, `PluginTask`, `ShellNavigateTarget`, the `ui` component prop interfaces (only the props listed in each component's styleguide entry), and `export declare function activate(ctx: PluginContext): void | Promise<void>` as the documented shape. A header comment: "`window.app` is not part of this API."
- [ ] Run the two test files; pass. Run `pnpm typecheck` once (the coordinator's gate also does).

### Task D4: Settings > Plugins
**Model:** sonnet **Depends on:** D1 (hooks, `useRunStatus`); area C's `useFeature` **Wave:** 3
**Files:** Create `renderer/settings/PluginsSection.tsx` (the section: Restricted mode, safe-mode notice, list, buttons), `renderer/settings/PluginRow.tsx`, `renderer/settings/CommunityPluginsDialog.tsx`, `renderer/settings/pluginsSectionModel.ts`, `renderer/settings/plugins.css` (classes `settings-plugins-`; tokens only). Test `tests/settings/pluginsSectionModel.test.ts`.
**Interfaces:** Consumes `usePlugins`, `usePluginsState`, `pluginsApi`, `useRunStatus`, `useFeature("community-plugins")`, `useShell().confirm/toast`, `useAttempt`. Produces `export function PluginsSection(): JSX.Element` (area C renders it after Settings > Features) and:
```ts
export interface PluginRowModel { badge: "Data only" | "Runs code"; switchOn: boolean; switchDisabled: boolean; switchHint: string;
  stateText: string; stateTone: "danger" | "muted" | null; warningsText: string; mainPartNote: string; timeText: string; keysNote: string }
export function pluginRowModel(v: PluginView, s: PluginsState, run: RunStatus | undefined): PluginRowModel;
export function communityAction(c: CommunityPluginView, s: PluginsState): { label: string; disabled: boolean; hint: string };
export function sortPlugins(list: readonly PluginView[]): PluginView[];   // by name, case-insensitive, then id
```
UI built from `SettingsSection`, `Field`, `Switch`, `Badge` (`outline` for the kind), `Button`, `List`/`ListRow`, `StatusDot`, `EmptyState` and `Dialog` (read their styleguide entries first). No new common component.
- [ ] Write `tests/settings/pluginsSectionModel.test.ts`:
  - kind badge: `kind: "data"` → `"Data only"`, `"code"` → `"Runs code"`.
  - `"a code plugin under Restricted mode cannot be switched on"`: `switchDisabled: true`, `switchHint: "Turn Restricted mode off to enable plugins that run code."`; a data plugin under Restricted mode is enabled-able.
  - `"safe mode disables every switch"`, hint `"Safe mode is on for this run. Restart without it to change plugins."`.
  - state texts: `damaged` → `reason`, tone danger; `needs-app` → `reason` (e.g. `"Needs Project Ops 0.14.0"`), muted; a non-empty `lastError` wins over `reason` and is danger.
  - `warningsText`: 0 → `""`, 1 → `"1 contrast warning"`, 2 across two themes → `"2 contrast warnings"` (sum of `themes[].warnings`).
  - `mainPartNote` when `hasMainPart`: `"Its background part needs a later version of Project Ops."`.
  - `timeText`: run `{ phase: "active", ms: 120 }` → `"Started in 120 ms"`; `starting` → `"Starting…"`; none → `""`.
  - `keysNote`: `droppedKeys: ["n"]` → `"The key n is used by the app, so it was left off."`.
  - `communityAction`: not installed → `Install`; installed same → `Installed`, disabled; `update: true`, version `1.1.0` → `"Update to 1.1.0"`; code while restricted → disabled, hint `"Turn Restricted mode off to install plugins that run code."`; `needs-app` → disabled with its `reason`.
  - `sortPlugins` by name then id.
- [ ] Run `pnpm exec vitest run tests/settings/pluginsSectionModel.test.ts`; fail.
- [ ] Implement the model, then the components. Section order: Restricted mode `Field` (switch bound to `usePluginsState().restricted`, `onChange` calls `pluginsApi.setRestricted` and never sets local state, so a declined prompt leaves it on; hint "While on, only plugins that add data such as themes are used. Plugins that run code can read and change everything the app can."); the safe-mode notice (`settings-note`) when `safeMode`; the list (or an `EmptyState` "No plugins installed" with the plugins folder hint); `btn-row` with Install from folder (toast `Installed <name>` on a result, nothing on `null`) and Open plugins folder; with the feature on, Browse community plugins (opens the dialog, which calls `pluginsApi.community()` once on open, shows a `Spinner`, an error line, and one row per entry with name, author, version, kind badge, description and the `communityAction` button) and Check for updates (same call; toast "Updates for N plugins" or "Every plugin is up to date").
- [ ] Row: name, `v<version>`, author (a `Button variant="link"` to `openAuthor` when `hasAuthorUrl`), kind badge, the enable `Switch` (label `Enable <name>`), state, warnings, notes, time, and Remove (`Button variant="quiet" icon="trash"`), which asks `useShell().confirm({ title: "Remove <name>?", body: "Its folder and its saved data are deleted.", confirmLabel: "Remove", danger: true })` first.
- [ ] Run the test; pass.

### Task D5: fixture plugin, seed, e2e spec
**Model:** sonnet **Depends on:** D3, D4, area A (IPC, install, community, safe mode), area B (the theme pack folder), area C (registry and `SettingsScreen` rendering the section) **Wave:** 4
**Files:** Create `e2e/fixtures/plugins/hello/manifest.json`, `e2e/fixtures/plugins/hello/main.js`, `e2e/plugins.spec.ts`. Modify `e2e/app.ts` (the `launch` signature, `stubMessageBoxes`), `scripts/lib/seed.mjs` (a `plugins` option), `e2e/scriptsLib.d.ts` (its type), `scripts/capture.mjs` (a `--seed-plugins` switch, so areas B and D can capture plugin themes).
**Interfaces:** Produces `launch(link?: string, opts?: { env?: Record<string, string>; args?: string[] })` (also `relaunch`), `stubMessageBoxes(app, answer: "confirm" | "cancel"): Promise<void>` and `messageBoxCount(app): Promise<number>`, `seedProfile(dir, { light?, plugins?: boolean })`.
- [ ] Fixture `hello`: manifest `{ manifestVersion: 1, id: "hello", name: "Hello", version: "1.0.0", minAppVersion: "0.13.0", apiVersion: 1, renderer: "main.js", author: "Project Ops tests", description: "The e2e fixture." }`. `main.js` uses `ctx.React.createElement` only (no JSX, no imports): a screen `{ name: "Hello", icon: "code", summary: "Fixture screen", component }` whose component loads `ctx.data.load()` and shows `Saved: <value>` and a `ctx.ui.Button` "Save hello" that saves `{ greeting: "hi" }`; a screen command `{ id: "wave", label: "Wave", keys: ["w"], run: () => ctx.shell.toast("info", "Waved") }`; a global command `{ id: "ping", label: "Ping hello", run: () => ctx.shell.toast("info", "Pong") }`; a settings section `{ title: "Hello settings", component: () => h("p", null, "Hello settings body") }`.
- [ ] `seed.mjs`: with `plugins: true`, copy `plugins/theme-pack/manifest.json` (and nothing else) into `<dir>/plugins/theme-pack/` and `e2e/fixtures/plugins/hello/{manifest.json,main.js}` into `<dir>/plugins/hello/`, with `copyFileSync` on each named file (never a directory copy). Paths are resolved from the repository root in `seed.mjs`. Default false, so other specs and captures are unchanged.
- [ ] `e2e/app.ts`: `launch` merges `opts.env` into the environment and appends `opts.args` before `ROOT`; `APP_PLUGIN_FIXTURES` is always `join(ROOT, "plugins")` (the repository's own `plugins/registry.json` and `plugins/<id>/<file>`, so the fixture list is the real list); the `profile` fixture reads a new option `plugins` (default false) and passes it to `seedProfile`. `stubMessageBoxes` patches `dialog.showMessageBox` (both call forms, parent first or not) to record the call in `globalThis.__boxes` and resolve `{ response: answer === "confirm" ? 0 : 1, checkboxChecked: false }`, by the button order in the contract additions.
- [ ] `e2e/plugins.spec.ts` (`test.use({ plugins: true })`), each step from the spec's Verification:
  - `"the theme pack works under Restricted mode"`: `plugins:state` is `{ restricted: true, safeMode: false }`; `plugins:set-enabled("theme-pack", true)` with no message box (`messageBoxCount` 0); `settings:set({ darkTheme: "theme-pack.solarized" })`; `document.documentElement.dataset.theme` is `"theme-pack.solarized"` and `getComputedStyle(...).getPropertyValue("--bg")` equals the pack's dark hard `bg`.
  - `"a code plugin cannot be enabled while Restricted mode is on"`: `plugins:set-enabled("hello", true)` rejects; the Settings row's switch is disabled with the hint text.
  - `"Restricted mode off, enable hello, use it, restart"`: stub `"cancel"` first, click the Restricted switch, still on; stub `"confirm"`, click it, off; enable hello (one box); the sidebar has a "Hello" link; open it; press `w` → toast "Waved"; palette (Ctrl+K) → "Ping hello" → "Pong"; Settings shows "Hello settings body"; click Save hello; `relaunch` → `Saved: {"greeting":"hi"}` on the Hello screen.
  - `"disable removes the screen without a restart"`: disable hello; the "Hello" link and the palette entry are gone; a `project-ops://open/hello` link opens the dashboard.
  - `"a deep link to a plugin screen waits for activation"`: relaunch with `project-ops://open/hello` → the Hello screen, not the dashboard.
  - `"install from the community list"`: profile without plugins (`test.use({ plugins: false })` in a nested describe); `settings:set({ features: { "community-plugins": true } })`; Browse community plugins → Theme pack → Install; the row shows "Installed"; `plugins:list` has `theme-pack` with `source: "community"`.
  - `"safe mode"`: relaunch with `{ args: ["--safe-mode"] }` → notice "Safe mode" in Settings > Plugins, no Hello link, `data-theme` is the default; relaunch with `{ env: { APP_SAFE_MODE: "1" } }` → same.
- [ ] Run `pnpm test:e2e -- e2e/plugins.spec.ts`; pass. Report any step that needed a change in another area.

### Task D6: guides
**Model:** haiku **Depends on:** D3, D4 (as built), areas A to C **Wave:** 4
**Files:** Create `docs/guides/write-a-plugin.md`, `docs/guides/feature-flags.md`. Modify `docs/guides/add-a-theme.md`, `docs/guides/add-an-app.md`, `docs/guides/not-built.md`.
- [ ] `write-a-plugin.md` must say: what a plugin is (folder, three file names, nothing else read); where the plugins folder is (Settings > Plugins > Open plugins folder); the theme pack's manifest line by line (every field, its rule and limit, the theme id rule, `<pluginId>.<themeId>` in settings, the 13 tokens, soft/hard fallback, contrast warnings and `pnpm theme:check plugins/theme-pack`); Restricted mode and safe mode from the author's side; then the hello plugin line by line (`activate`/`deactivate`, every `ctx` member with its rule: one screen, screen command keys and the dropped-key note, palette-only global commands, settings section, 1 MB data, `onDispose`, the 10 s limit, errors and the boundary, the `?v=` reload on install); `ctx.React` and no bundled React; the `ctx.ui` list; `window.app` is not API; no network; how to publish to the community list (a pull request adding `plugins/<id>/` and the `registry.json` entry, `node scripts/plugin-registry.mjs`); `apiVersion` rises only on a breaking change.
- [ ] `feature-flags.md`: the `FEATURES` entry fields; stable vs experimental (`owner`, `removeBy`, the expiry test); gating in the page (`useFeature`, `AppDefinition.feature`) and in main; "off" is hidden and idle, never a migration or a deleted row; `dependsOn`; how to retire a flag (promote: drop `owner`/`removeBy`, stage stable; delete: remove the entry and every `useFeature` call; old stored overrides heal away).
- [ ] `add-a-theme.md`: a theme can now also be a plugin (link to the guide); built-in ids stay bare; `contrastRules.ts`, `color.ts`, `tokens.ts` now live in `shared/theme/`; `THEMES` is the built-in list only.
- [ ] `add-an-app.md`: the registry is a store (`appRegistry.ts`); `feature` on `AppDefinition`; plugin screens follow built-ins; an app id must not be a plugin id (reserved list); no fixed title-bar switch any more (the sidebar).
- [ ] `not-built.md`: the Node-side host outline: `host.js` and the manifest `main` field are reserved; a utility process per plugin, its own IPC broker, declared file and network permissions, the security model change it needs, and what the row says today.

### Task D7: CLAUDE.md, changelog, README
**Model:** sonnet (CLAUDE.md is long and dense; haiku misses cross-references) **Depends on:** D5, D6 (as built) **Wave:** 4
**Files:** Modify `CLAUDE.md`, `CHANGELOG.md` (under `## Unreleased`), `README.md` ("Use it" and "Limits").
- [ ] `CLAUDE.md`: intro (plugins, feature flags, the theme pack, Settings > Features and > Plugins; version 0.13.0); Terms (plugin, data-only, code plugin, contribution, feature, Restricted mode, safe mode, community list); Layout (`electron/features/plugins/`, `shared/plugins/`, `shared/features.ts`, `shared/theme/`, `renderer/plugins/`, `renderer/shell/registry/`, `renderer/hooks/usePlugins.ts`, `useFeatures.ts`, the settings files, `plugin-api/`, `plugins/`, `e2e/fixtures/plugins/`); How it fits together (a Plugins bullet: scan, install, serve, activation runner and guard, registry; a Features bullet; the CSP line gains the plugins host; Shell and registry no longer a constant; Commands: `Ctrl/Cmd+1..9` follow the remaining screens; Settings lists the `features` key); Rules (new IPC: plugin channels take an id, a boolean or a JSON value; a feature gate is `isFeatureOn` only); Security model (the named exception with every guard rail and the "Not closed" list); Stored data (`006_plugins`, `meta.plugins_restricted`, reset behaviour, not exported); Verifying without a person (`APP_SAFE_MODE`, `--safe-mode`, `APP_PLUGIN_FIXTURES`, `--seed-plugins`, the e2e `plugins` spec and `stubMessageBoxes`); Known gaps (community list against the live host, a plugin that hangs the page's main thread, the real folder dialog, the spike's dev-server result if the fallback was built, close the `0.1.0` version gap).
- [ ] `CHANGELOG.md` owner-facing bullets: plugins from a folder; the theme pack; Restricted mode and safe mode; switch Tasks, Resources, News and Usage meters off in Settings > Features; community plugins as an experimental feature.
- [ ] `README.md`: one "Use it" bullet each for plugins and features; one "Limits" line (plugin code runs with full trust once Restricted mode is off).

### Contract additions D needs
- `PluginView.installedAt: number` (ms; changes on every install and update): the module query stamp.
- `appRegistry.ts`: `export function setPluginsSettled(): void` (held deep links resolve after it); `PluginScreenDef = { name: string; icon: IconName; summary: string; component: ComponentType; commands: readonly { id: string; label: string; keys?: readonly string[]; run(): void }[] }` with ids local (the registry prefixes `<pluginId>.`); `PluginCommandDef = { id: string; label: string; run(): void }`; `registerPluginScreen` returns `{ dispose(): void; droppedKeys: string[] }` so the row can say a key was left off.
- Main, on `plugins:activation(id, "failed", msg)`: stores `last_error`, sets `enabled = 0`, clears `starting`, pushes `plugins:changed`.
- Main's message boxes use `buttons: [<confirm label>, "Cancel"]`, `defaultId: 1`, `cancelId: 1`, so a stub answers `0` to confirm.
- `APP_PLUGIN_FIXTURES=<dir>` reads `<dir>/registry.json` and `<dir>/<id>/<file>`, so the repository's `plugins/` folder is the fixture.

## Waves and owners

One worker per row. Workers in one wave own disjoint files; the coordinator runs `pnpm typecheck && pnpm test` and commits after each wave.

| Wave | Worker | Tasks | Model |
| --- | --- | --- | --- |
| 1a | 1 | A1 | haiku |
| 1a | 2 | C1 | sonnet |
| 1b | 3 | A2 | sonnet |
| 1b | 4 | A3 | sonnet |
| 1b | 5 | B1 | sonnet |
| 1b | 6 | C2 | sonnet |
| 2 | 7 | A4, A5 | sonnet |
| 2 | 8 | A6 | sonnet |
| 2 | 9 | A7 (spike first) | sonnet |
| 2 | 10 | C3 | sonnet |
| 2 | 11 | C4, C5, C6 | sonnet |
| 2 | 12 | C7 | sonnet |
| 2 | 13 | D1 | sonnet |
| 2 | 14 | B5, B6 | sonnet |
| 3 | 15 | A8 | sonnet |
| 3 | 16 | A9, A10 | sonnet |
| 3 | 17 | B2, B3, B4 | sonnet |
| 3 | 18 | D3 | sonnet |
| 3 | 19 | D4, C8 | sonnet |
| 4 | 20 | D5 | sonnet |
| 4 | 21 | D6, D7 | sonnet |

Commits: after wave 1 (`Shared:`), after wave 2 in three (`Main:` pure rules, files and the plugin host; `Shell:` registry and feature gating; `Theme:` the theme pack and `theme:check`), after wave 3 in three (`Main:` plugins and the community list; `Theme:` plugin themes in the page; `Settings:` Features and Plugins with the runtime), after wave 4 in two (`E2E:` and `Docs:`).

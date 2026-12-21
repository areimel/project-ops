// Plugins in main: the folder, the scan, the rows and what the rest of main asks (themes, serving, safe mode).
// The dialogs and the install flows are in pluginInstall.ts. This file never imports window.ts.
import { app } from "electron";
import { join } from "node:path";
import { PLUGIN_FILES, PLUGIN_LIMITS } from "../../../shared/plugins/manifest";
import { toThemeEntry, type PluginThemeView } from "../../../shared/plugins/themes";
import type { PluginsState, PluginView } from "../../../shared/plugins/view";
import { BUILTIN_THEME_ENTRIES, type Contrast, type ResolvedMode, type ThemeEntry, type ThemeRef } from "../../../shared/theme";
import type { ThemePalette } from "../../../shared/theme/tokens";
import {
  deletePluginRow, getPluginRow, isRestricted, listPluginRows, patchPluginRow, upsertPluginRow,
} from "../../store/plugins";
import { readSmallFileSync } from "../smallFile";
import { log } from "../logger";
import { scanPluginsFolder } from "./pluginFiles";
import {
  activeThemes, canServe, judgeEntry, reconcileRows, splitThemeRef, themePaletteFrom, toPluginView,
} from "./pluginScanCore";
import { startupPaletteFrom, sweepStarting } from "./pluginRulesCore";
import { getEntries, firePluginsChanged, hasScanned, isSafeMode, onPluginsChanged, setEntries } from "./pluginState";

export { isSafeMode, onPluginsChanged, firePluginsChanged };

/** The absolute plugins folder. Made on first install, never here. */
export const pluginsRoot = (): string => join(app.getPath("userData"), "plugins");

let latest = 0;
let current: Promise<void> = Promise.resolve();
let firstScan: Promise<void> = Promise.resolve();
let busy = false;

export function isPluginsRestricted(): boolean {
  try { return isRestricted(); } catch { return true; }
}

export const pluginsState = (): PluginsState => ({ restricted: isPluginsRestricted(), safeMode: isSafeMode() });

/** Synchronous. Clears rows left marked "starting" (also in safe mode), then scans unless in safe mode. After the db is open. */
export function initPlugins(): void {
  try {
    for (const s of sweepStarting(listPluginRows())) patchPluginRow(s.id, s.patch);
  } catch (e) {
    log.warn("plugins", `Could not check the plugin start marks: ${e instanceof Error ? e.message : String(e)}`);
  }
  if (isSafeMode()) {
    log.warn("plugins", "Safe mode: plugins are off for this run.");
    return;
  }
  firstScan = rescanPlugins();
}

/** Resolves when the newest scan has been applied. A scan that was superseded waits for the newer one. */
export function rescanPlugins(): Promise<void> {
  if (isSafeMode()) return Promise.resolve();
  const mine = ++latest;
  const run = (async () => {
    const found = await scanPluginsFolder(pluginsRoot());
    if (mine !== latest) return current;
    if (found === null) {
      // The folder exists but could not be read: keep the snapshot and every row (and its data), and say so once.
      log.warn("plugins", "The plugins folder could not be read, so the plugin list was left as it was.");
      if (!hasScanned()) setEntries(getEntries());
      firePluginsChanged();
      return undefined;
    }
    // No await from here to the end: the verdicts, the rows and the snapshot change together.
    const found2 = found.entries.map((f) => judgeEntry(f.folder, f.manifestText, app.getVersion()));
    try {
      const plan = reconcileRows(listPluginRows(), found2, Date.now(), found.present);
      for (const row of plan.insert) upsertPluginRow(row);
      for (const id of plan.remove) deletePluginRow(id);
      for (const x of plan.version) patchPluginRow(x.id, { version: x.version });
      for (const x of plan.disable) patchPluginRow(x.id, { enabled: false, starting: false, lastError: x.lastError });
    } catch (e) {
      log.warn("plugins", `Could not update the plugin list: ${e instanceof Error ? e.message : String(e)}`);
    }
    setEntries(found2);
    firePluginsChanged();
    return undefined;
  })();
  current = run;
  return run;
}

const settled = async (): Promise<void> => { if (!isSafeMode()) await firstScan; };

export async function listPlugins(): Promise<PluginView[]> {
  if (isSafeMode()) return [];
  await settled();
  const rows = new Map(listPluginRows().map((r) => [r.id, r]));
  return getEntries().map((e) => toPluginView(e, rows.get(e.id)));
}

export async function listPluginThemes(): Promise<PluginThemeView[]> {
  if (isSafeMode()) return [];
  await settled();
  return activeThemes(getEntries(), listPluginRows(), false);
}

/** Built-in themes plus those of enabled, compatible plugins, from the last scan. */
export function availableThemes(): readonly ThemeEntry[] {
  if (isSafeMode() || !hasScanned()) return BUILTIN_THEME_ENTRIES;
  return [...BUILTIN_THEME_ENTRIES, ...activeThemes(getEntries(), listPluginRows(), false).map(toThemeEntry)];
}

/** The palette of an available plugin theme (soft/hard fallback applied); null when it is not available now. */
export function pluginThemePalette(ref: ThemeRef, mode: ResolvedMode, contrast: Contrast): ThemePalette | null {
  if (!hasScanned()) return null;
  return themePaletteFrom(getEntries(), listPluginRows(), isSafeMode(), ref, mode, contrast);
}

/** One bounded manifest read, before any scan. Never throws; null means use the default theme. */
export function startupPalette(ref: ThemeRef, mode: ResolvedMode, contrast: Contrast): ThemePalette | null {
  try {
    if (isSafeMode()) return null;
    const parts = splitThemeRef(ref);
    if (!parts) return null;
    const text = readSmallFileSync(join(pluginsRoot(), parts.pluginId, PLUGIN_FILES.manifest), PLUGIN_LIMITS.manifestBytes);
    return startupPaletteFrom(
      ref, text, getPluginRow(parts.pluginId) ?? undefined, { safeMode: false, appVersion: app.getVersion() }, mode, contrast,
    );
  } catch {
    return null;
  }
}

/** The real path of a plugin file the app scheme may serve now, else null. */
export function servableFile(id: string, file: string): string | null {
  try {
    const entry = getEntries().find((e) => e.id === id);
    const ok = canServe(entry, getPluginRow(id) ?? undefined, { restricted: isPluginsRestricted(), safeMode: isSafeMode() }, file);
    return ok ? join(pluginsRoot(), id, file) : null;
  } catch {
    return null;
  }
}

export function installedVersions(): ReadonlyMap<string, string> {
  return new Map(listPluginRows().map((r) => [r.id, r.version]));
}

/** One install or remove at a time. */
export async function runPluginChange<T>(fn: () => Promise<T>): Promise<T> {
  if (busy) throw new Error("Another plugin change is still running. Try again in a moment.");
  busy = true;
  try { return await fn(); } finally { busy = false; }
}

/** Insert or update the row for an installed folder: `enabled` and `codeOk` are kept (the rescan after it applies the code rule), the error and the start mark are cleared. */
export function commitInstall(id: string, version: string, source: "folder" | "community", now: number): void {
  const old = getPluginRow(id);
  upsertPluginRow({ id, enabled: old?.enabled ?? false, source, version, installedAt: now, lastError: "", starting: false, codeOk: old?.codeOk ?? false });
}

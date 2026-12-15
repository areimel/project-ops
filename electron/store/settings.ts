import { BrowserWindow, nativeTheme } from "electron";
import { SETTINGS_VERSION, classifySettingsFile, defaultSettings, healSettings, healSettingsPatch, type Settings } from "../../shared/settings";
import { WINDOW_BG, resolveVariant } from "../../shared/theme";
import { log } from "../features/logger";
import { getDb, isDbNewer } from "./db";
import { isLegacyNewer } from "./legacyImport";
import { clearSettingsRows, readSettingsRows, writeSettingsRows } from "./sql/settingsRows";

// Settings live in the database's `settings` table (one row per key) with meta.settings_version.
const listeners = new Set<(s: Settings) => void>();
let current: Settings | null = null;
let newer = false;      // saved by a newer version (the rows or the whole database): use defaults and never write

export function getSettings(): Settings {
  if (current) return current;
  if (isDbNewer() || isLegacyNewer("settings")) { newer = true; return (current = defaultSettings()); }
  const stored = readSettingsRows(getDb());
  if (stored === undefined) return (current = defaultSettings());
  newer = classifySettingsFile(stored) === "newer";
  if (newer) log.warn("settings", "The settings were saved by a newer version; using defaults and leaving them alone");
  return (current = newer ? defaultSettings() : healSettings(stored));
}

export const SAVE_FAILED = "The settings could not be saved, so nothing was changed. Try again; if it keeps failing, the log in the data folder says why.";
export const RESET_FAILED = "The settings could not be reset, so they were kept as they were. Try again; if it keeps failing, the log in the data folder says why.";

/**
 * Persists unless the settings (or the database) belong to a newer version. A failed write is logged and thrown as
 * SAVE_FAILED, before anything in memory changes: the owner must never see a value that is not saved.
 */
function persist(next: Settings): void {
  if (newer) return;
  try { writeSettingsRows(getDb(), next, SETTINGS_VERSION); } catch (e) {
    log.error("settings", "Could not save the settings", e);
    throw new Error(SAVE_FAILED);
  }
}

/** nativeTheme follows the mode (menus, dialogs, prefers-color-scheme); the window background follows the variant. */
export function applySettingsToNative(s: Settings = getSettings()): void {
  nativeTheme.themeSource = s.mode;
  const { theme, mode, contrast } = resolveVariant(s, nativeTheme.shouldUseDarkColors);
  const bg = WINDOW_BG[theme][mode][contrast];
  for (const win of BrowserWindow.getAllWindows()) if (!win.isDestroyed()) win.setBackgroundColor(bg);
}

function notify(s: Settings): void {
  for (const cb of [...listeners]) {
    try { cb(s); } catch { /* one bad listener must not stop the others */ }
  }
}

/** `patch` is untrusted: unknown and invalid keys are dropped. Saved first; a failed save throws and changes nothing. */
export function updateSettings(patch: unknown): Settings {
  const prev = getSettings();
  const next = { ...prev, ...healSettingsPatch(patch) };
  if ((Object.keys(next) as (keyof Settings)[]).every((k) => next[k] === prev[k])) return prev;
  persist(next);
  current = next;
  applySettingsToNative(next);
  notify(next);
  return next;
}

/**
 * Data reset: back to defaults and the rows removed (a newer database is moved aside by resetData first). A failed
 * clear is logged and thrown as RESET_FAILED, with the settings left as they were.
 */
export function resetSettings(): Settings {
  try { if (!isDbNewer()) clearSettingsRows(getDb()); } catch (e) {
    log.error("settings", "Could not clear the settings", e);
    throw new Error(RESET_FAILED);
  }
  newer = false;
  current = defaultSettings();
  applySettingsToNative(current);
  notify(current);
  return current;
}

export function onSettingsChanged(cb: (s: Settings) => void): () => void {
  listeners.add(cb);
  return () => { listeners.delete(cb); };
}

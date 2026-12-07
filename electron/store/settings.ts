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

/** Persists unless the settings (or the database) belong to a newer version. A failed write is logged, not thrown. */
function persist(next: Settings): void {
  if (newer) return;
  try { writeSettingsRows(getDb(), next, SETTINGS_VERSION); } catch (e) { log.error("settings", "Could not save the settings", e); }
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

/** `patch` is untrusted: unknown and invalid keys are dropped. */
export function updateSettings(patch: unknown): Settings {
  const prev = getSettings();
  const next = { ...prev, ...healSettingsPatch(patch) };
  if ((Object.keys(next) as (keyof Settings)[]).every((k) => next[k] === prev[k])) return prev;
  current = next;
  persist(next);
  applySettingsToNative(next);
  notify(next);
  return next;
}

/** Data reset: back to defaults and the rows removed (a newer database is moved aside by resetData first). */
export function resetSettings(): Settings {
  try { if (!isDbNewer()) clearSettingsRows(getDb()); } catch (e) { log.error("settings", "Could not clear the settings", e); }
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

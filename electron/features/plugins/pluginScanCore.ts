// Plugin scan, pure part: the verdict on one folder, the row bookkeeping and the views (no electron, no fs).
import { PLUGIN_FILES, PLUGIN_LIMITS, THEME_LOCAL_ID, compatibility, healManifest, isPluginId, pluginKind } from "../../../shared/plugins/manifest";
import type { PluginManifest, PluginState } from "../../../shared/plugins/manifest";
import { contrastWarnings, paletteFor, themeRef } from "../../../shared/plugins/themes";
import type { PluginThemeView } from "../../../shared/plugins/themes";
import type { PluginView } from "../../../shared/plugins/view";
import type { Contrast, ResolvedMode } from "../../../shared/theme";
import type { ThemePalette } from "../../../shared/theme/tokens";
import type { PluginRow } from "../../store/pluginsCore";

export interface PluginEntry { id: string; manifest: PluginManifest | null; state: PluginState; reason: string; themes: PluginThemeView[] }

const damaged = (id: string, reason: string): PluginEntry => ({ id, manifest: null, state: "damaged", reason, themes: [] });

/** The verdict on one folder. Never throws. `manifestText` is null when the file was missing, too large or not a regular file. */
export function judgeEntry(folder: string, manifestText: string | null, appVersion: string): PluginEntry {
  try {
    if (manifestText === null || Buffer.byteLength(manifestText, "utf8") > PLUGIN_LIMITS.manifestBytes) {
      return damaged(folder, `${PLUGIN_FILES.manifest} is missing, too large or not a regular file.`);
    }
    let raw: unknown;
    try { raw = JSON.parse(manifestText); } catch { return damaged(folder, `${PLUGIN_FILES.manifest} is not valid JSON.`); }
    const healed = healManifest(raw);
    if (!healed.ok) return damaged(folder, healed.reason);
    const m = healed.manifest;
    if (m.id !== folder) return damaged(folder, `The manifest's id "${m.id}" does not match its folder name "${folder}".`);
    const { state, reason } = compatibility(m, appVersion);
    const themes = m.themes.map((def): PluginThemeView => ({
      ref: themeRef(m.id, def.id), pluginId: m.id, name: def.name, variants: def.variants, warnings: contrastWarnings(def),
    }));
    return { id: folder, manifest: m, state, reason, themes };
  } catch {
    return damaged(folder, "The plugin folder could not be read.");
  }
}

export const NOW_CODE_TEXT = "This plugin now includes code, so it was switched off. Switch it on again to let it run.";

/**
 * New folders get a disabled row; a row goes only when nothing by its name is left in the plugins folder (`present`
 * lists every valid id name there, also a symlink or a folder past the cap; default: the scanned entries); a changed
 * manifest version is written to its row; an enabled plugin that became a code plugin without the owner's code consent
 * is switched off.
 */
export function reconcileRows(
  rows: readonly PluginRow[], entries: readonly PluginEntry[], now: number, presentNames?: readonly string[],
): { insert: PluginRow[]; remove: string[]; version: { id: string; version: string }[]; disable: { id: string; lastError: string }[] } {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const present = new Set([...entries.map((e) => e.id), ...(presentNames ?? [])]);
  const insert: PluginRow[] = [];
  const version: { id: string; version: string }[] = [];
  const disable: { id: string; lastError: string }[] = [];
  for (const e of entries) {
    const row = byId.get(e.id);
    if (!row) {
      if (isPluginId(e.id)) insert.push({ id: e.id, enabled: false, source: "folder", version: e.manifest?.version ?? "", installedAt: now, lastError: "", starting: false, codeOk: false });
    } else if (e.manifest) {
      if (row.version !== e.manifest.version) version.push({ id: e.id, version: e.manifest.version });
      if (e.manifest.renderer && row.enabled && !row.codeOk) disable.push({ id: e.id, lastError: NOW_CODE_TEXT });
    }
  }
  return { insert, remove: rows.filter((r) => !present.has(r.id)).map((r) => r.id), version, disable };
}

export function toPluginView(entry: PluginEntry, row: PluginRow | undefined): PluginView {
  const m = entry.manifest;
  return {
    id: entry.id,
    name: m ? m.name : entry.id,
    version: m ? m.version : "",
    author: m ? m.author : "",
    description: m ? m.description : "",
    kind: m ? pluginKind(m) : "data",
    enabled: row?.enabled ?? false,
    source: row?.source ?? "folder",
    state: entry.state,
    reason: entry.reason,
    lastError: row?.lastError ?? "",
    themes: entry.themes.map((t) => ({ ref: t.ref, name: t.name, warnings: t.warnings })),
    hasAuthorUrl: m !== null && m.authorUrl !== null,
    hasMainPart: m?.hasMainPart ?? false,
    installedAt: row?.installedAt ?? 0,
  };
}

/** The themes of enabled, compatible plugins, by plugin id; none in safe mode. */
export function activeThemes(entries: readonly PluginEntry[], rows: readonly PluginRow[], safeMode: boolean): PluginThemeView[] {
  if (safeMode) return [];
  const enabled = new Set(rows.filter((r) => r.enabled).map((r) => r.id));
  return entries
    .filter((e) => e.state === "ok" && enabled.has(e.id))
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    .flatMap((e) => e.themes);
}

/** The palette of an enabled, compatible plugin's theme, with the soft/hard fallback applied; else null. */
export function themePaletteFrom(
  entries: readonly PluginEntry[], rows: readonly PluginRow[], safeMode: boolean, ref: string, mode: ResolvedMode, contrast: Contrast,
): ThemePalette | null {
  const t = activeThemes(entries, rows, safeMode).find((x) => x.ref === ref);
  return t ? paletteFor(t, mode, contrast) : null;
}

/** May this file be served now: an enabled, compatible code plugin the owner agreed may run code, with Restricted mode and safe mode off. */
export function canServe(
  entry: PluginEntry | undefined, row: PluginRow | undefined, o: { restricted: boolean; safeMode: boolean }, file: string,
): boolean {
  if (o.restricted || o.safeMode) return false;
  if (file !== PLUGIN_FILES.renderer && file !== PLUGIN_FILES.styles) return false;
  return !!entry && entry.state === "ok" && entry.manifest !== null && entry.manifest.renderer && row?.enabled === true && row.codeOk;
}

/** Split "<pluginId>.<themeId>"; null for anything else (a built-in id has no dot). */
export function splitThemeRef(ref: string): { pluginId: string; themeId: string } | null {
  const i = ref.indexOf(".");
  if (i < 0) return null;
  const pluginId = ref.slice(0, i), themeId = ref.slice(i + 1);
  return isPluginId(pluginId) && THEME_LOCAL_ID.test(themeId) ? { pluginId, themeId } : null;
}

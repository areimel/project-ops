// Plugin rules, pure part: safe mode, enabling, the activation guard, saved data and the startup palette.
import { PLUGIN_LIMITS } from "../../../shared/plugins/manifest";
import { paletteFor } from "../../../shared/plugins/themes";
import type { ActivationReport } from "../../../shared/plugins/view";
import type { Contrast, ResolvedMode } from "../../../shared/theme";
import type { ThemePalette } from "../../../shared/theme/tokens";
import type { PluginRow } from "../../store/pluginsCore";
import { judgeEntry, splitThemeRef, type PluginEntry } from "./pluginScanCore";

export const SAFE_MODE_TEXT = "Plugins are off for this run (safe mode). Restart without safe mode to change them.";
export const STARTING_TEXT = "This plugin did not finish starting last time, so it was switched off.";

export function safeModeFrom(argv: readonly string[], env: Readonly<Record<string, string | undefined>>): boolean {
  return argv.includes("--safe-mode") || env.APP_SAFE_MODE === "1";
}

export type EnableStep = { kind: "refuse"; text: string } | { kind: "ask" } | { kind: "set" };

export function enableStep(entry: PluginEntry | undefined, on: boolean, o: { restricted: boolean; safeMode: boolean }): EnableStep {
  if (o.safeMode) return { kind: "refuse", text: SAFE_MODE_TEXT };
  if (!on) return { kind: "set" };
  if (!entry) return { kind: "refuse", text: "That plugin is not installed." };
  if (entry.state !== "ok" || entry.manifest === null) return { kind: "refuse", text: `This plugin cannot be switched on: ${entry.reason}` };
  if (!entry.manifest.renderer) return { kind: "set" };
  if (o.restricted) return { kind: "refuse", text: "Turn Restricted mode off first: code plugins cannot run while it is on." };
  return { kind: "ask" };
}

/** What the page's activation report changes in the plugin's row; null for a plugin that is not enabled. */
export function activationPatch(row: PluginRow | undefined, report: ActivationReport, message: string): Partial<PluginRow> | null {
  if (!row || !row.enabled) return null;
  if (report === "start") return { starting: true };
  if (report === "ok") return { starting: false, lastError: "" };
  const text = message.replace(/\s+/g, " ").trim().slice(0, PLUGIN_LIMITS.errorText);
  return { enabled: false, starting: false, lastError: text === "" ? "The plugin failed to start." : text };
}

/** A row still marked starting means the last run died while that plugin was starting. */
export function sweepStarting(rows: readonly PluginRow[]): { id: string; patch: Partial<PluginRow> }[] {
  return rows.filter((r) => r.starting).map((r) => ({ id: r.id, patch: { enabled: false, starting: false, lastError: STARTING_TEXT } }));
}

/** The JSON text to store for a plugin's data. Throws an owner-readable Error. */
export function encodePluginData(value: unknown): string {
  let json: string | undefined;
  try { json = JSON.stringify(value); } catch { json = undefined; }
  if (json === undefined) throw new Error("This value cannot be saved: it is not JSON.");
  if (Buffer.byteLength(json, "utf8") > PLUGIN_LIMITS.dataBytes) throw new Error("This plugin's data is over 1 MB, so it was not saved.");
  return json;
}

/** The palette for the first window colour, from one manifest read, before any scan. Null means use the default. Never throws. */
export function startupPaletteFrom(
  ref: string, manifestText: string | null, row: PluginRow | undefined,
  o: { safeMode: boolean; appVersion: string }, mode: ResolvedMode, contrast: Contrast,
): ThemePalette | null {
  try {
    if (o.safeMode || !row?.enabled) return null;
    const parts = splitThemeRef(ref);
    if (!parts) return null;
    const entry = judgeEntry(parts.pluginId, manifestText, o.appVersion);
    if (entry.state !== "ok") return null;
    const theme = entry.themes.find((t) => t.ref === ref);
    return theme ? paletteFor(theme, mode, contrast) : null;
  } catch {
    return null;
  }
}

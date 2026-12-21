// What the plugin handlers do that asks the owner or touches the plugins folder: Restricted mode, switching on,
// installing from a folder, removing. After every dialog the window and the row are checked again before any write.
import { mkdir, realpath } from "node:fs/promises";
import { join } from "node:path";
import { shell } from "electron";
import { PLUGIN_FILES, PLUGIN_LIMITS, healManifest } from "../../../shared/plugins/manifest";
import { supersededError } from "../../../shared/superseded";
import {
  deletePluginRow, disableAllPlugins, getPluginData, getPluginRow, listPluginRows, patchPluginRow, setPluginData, setPluginEnabled, setRestricted,
} from "../../store/plugins";
import { getWindow } from "../../window";
import { pickFolder } from "../files";
import { isDirectory } from "../fsUtil";
import { openExternalHttps } from "../links";
import { readSmallFile } from "../smallFile";
import { askOwner } from "./pluginAsk";
import { installFiles, readPluginSource, removePluginFolder } from "./pluginFiles";
import { SAFE_MODE_TEXT, activationPatch, enableStep, encodePluginData } from "./pluginRulesCore";
import { firePluginsChanged, getEntries, isSafeMode } from "./pluginState";
import { commitInstall, isPluginsRestricted, listPlugins, pluginsRoot, pluginsState, rescanPlugins, runPluginChange } from "./plugins";
import type { ActivationReport, PluginsState } from "../../../shared/plugins/view";

const NOT_INSTALLED = "That plugin is not installed.";

/** Every write channel: nothing changes in safe mode. */
function writable(): void {
  if (isSafeMode()) throw new Error(SAFE_MODE_TEXT);
}

/** The window closed while a dialog was open: stop quietly, nothing was written. */
function windowStillThere(): void {
  if (!getWindow()) throw supersededError();
}

export async function setRestrictedMode(on: boolean): Promise<PluginsState> {
  writable();
  if (!on) {
    const yes = await askOwner({
      message: "Turn off Restricted mode?",
      detail: "Code plugins you switch on will run inside Project Ops with its full access: they can read your projects, tasks and notes and change your settings. Only do this for plugins you trust.",
      confirm: "Turn off",
    });
    windowStillThere();
    if (!yes) return pluginsState();
  }
  setRestricted(on);
  firePluginsChanged();
  return pluginsState();
}

export async function setEnabled(id: string, on: boolean): Promise<void> {
  writable();
  await listPlugins();   // the first scan has been applied
  const step = (): ReturnType<typeof enableStep> =>
    enableStep(getEntries().find((e) => e.id === id), on, { restricted: isPluginsRestricted(), safeMode: isSafeMode() });
  if (!getPluginRow(id)) throw new Error(NOT_INSTALLED);
  let consent = false;
  let s = step();
  if (s.kind === "refuse") throw new Error(s.text);
  if (s.kind === "ask") {
    const name = getEntries().find((e) => e.id === id)?.manifest?.name ?? id;
    const yes = await askOwner({
      message: `Let ${name} run code?`,
      detail: "A code plugin runs inside Project Ops with its full access. Switch it on only if you trust its author.",
      confirm: "Switch on",
    });
    windowStillThere();
    if (!yes) return;
    consent = true;
    // The plugin may have been removed, or Restricted mode turned back on, while the dialog was open.
    if (!getPluginRow(id)) throw new Error(NOT_INSTALLED);
    s = step();
    if (s.kind === "refuse") throw new Error(s.text);
  }
  if (!setPluginEnabled(id, on)) throw new Error(NOT_INSTALLED);
  patchPluginRow(id, on ? { starting: false, lastError: "", ...(consent ? { codeOk: true } : {}) } : { starting: false });
  firePluginsChanged();
}

export function installFromFolder(): Promise<{ id: string; name: string } | null> {
  writable();
  return runPluginChange(async () => {
    const picked = await pickFolder({ title: "Install a plugin from a folder" });
    if (picked === null) return null;
    windowStillThere();
    let dir: string;
    try { dir = await realpath(picked); } catch { throw new Error("That folder could not be read."); }
    if (!(await isDirectory(dir))) throw new Error("That is not a folder.");
    const text = await readSmallFile(join(dir, PLUGIN_FILES.manifest), PLUGIN_LIMITS.manifestBytes);
    if (text === null) throw new Error(`${PLUGIN_FILES.manifest} is missing, too large or not a regular file.`);
    let raw: unknown;
    try { raw = JSON.parse(text); } catch { throw new Error(`${PLUGIN_FILES.manifest} is not valid JSON.`); }
    const healed = healManifest(raw);
    if (!healed.ok) throw new Error(healed.reason);
    const m = healed.manifest;
    const files = await readPluginSource(dir, m);   // everything is in memory before anything is written
    const old = getPluginRow(m.id);
    if (!old && listPluginRows().length >= PLUGIN_LIMITS.plugins) {
      throw new Error("You have 50 plugins, the most there can be. Remove one first.");
    }
    if (old) {
      const oldName = getEntries().find((e) => e.id === m.id)?.manifest?.name ?? m.id;
      const yes = await askOwner({
        message: `Replace ${oldName} ${old.version} with ${m.name} ${m.version}?`,
        detail: "Its files are replaced. Whether it is switched on and its saved data are kept.",
        confirm: "Replace",
      });
      windowStillThere();
      if (!yes) return null;
    }
    const now = Date.now();
    await installFiles(pluginsRoot(), m.id, files, now);
    commitInstall(m.id, m.version, "folder", now);
    await rescanPlugins();
    return { id: m.id, name: m.name };
  });
}

export function removePlugin(id: string): Promise<void> {
  writable();
  return runPluginChange(async () => {
    const entry = getEntries().find((e) => e.id === id);
    if (!getPluginRow(id) && !entry) throw new Error(NOT_INSTALLED);
    const yes = await askOwner({
      message: `Remove ${entry?.manifest?.name ?? id}?`, detail: "Its folder and its saved data are deleted.", confirm: "Remove",
    });
    windowStillThere();
    if (!yes) return;
    await removePluginFolder(pluginsRoot(), id);
    deletePluginRow(id);
    await rescanPlugins();
  });
}

/** Allowed in safe mode (it reads no manifest) and outside it: no prompt, switching off never needs one. */
export function disableAllPluginRows(): number {
  const n = disableAllPlugins();
  firePluginsChanged();
  return n;
}

export async function openPluginsFolder(): Promise<void> {
  const root = pluginsRoot();
  await mkdir(root, { recursive: true });
  const err = await shell.openPath(root);
  if (err) throw new Error("The plugins folder could not be opened.");
}

export async function openAuthor(id: string): Promise<void> {
  writable();   // no manifest is read in safe mode
  await listPlugins();
  const url = getEntries().find((e) => e.id === id)?.manifest?.authorUrl ?? null;
  if (url === null) throw new Error("This plugin has no author link.");
  if (!openExternalHttps(url)) throw new Error("This plugin has no author link.");
}

export function getData(id: string): unknown {
  if (!getPluginRow(id)) throw new Error(NOT_INSTALLED);
  const json = getPluginData(id);
  if (json === null) return null;
  try { return JSON.parse(json); } catch { return null; }
}

export function setData(id: string, value: unknown): void {
  writable();
  if (!getPluginRow(id)) throw new Error(NOT_INSTALLED);
  setPluginData(id, encodePluginData(value));
}

export function reportActivation(id: string, report: ActivationReport, message: string): void {
  writable();
  const patch = activationPatch(getPluginRow(id) ?? undefined, report, message);
  if (!patch) return;
  patchPluginRow(id, patch);
  if (report === "failed") firePluginsChanged();
}

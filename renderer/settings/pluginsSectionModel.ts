import type { CommunityPluginView, PluginsState, PluginView } from "../../shared/plugins/view";
import type { RunStatus } from "../plugins/runtimeStore";
import { plural } from "../utils/plural";

export interface PluginRowModel {
  badge: "Data only" | "Runs code";
  switchOn: boolean;
  switchDisabled: boolean;
  switchHint: string;
  stateText: string;
  stateTone: "danger" | "muted" | null;
  warningsText: string;
  mainPartNote: string;
  timeText: string;
  keysNote: string;
}

const SAFE_HINT = "Safe mode is on for this run. Restart without it to change plugins.";

function listKeys(keys: readonly string[]): string {
  return keys.length < 2 ? keys.join("") : `${keys.slice(0, -1).join(", ")} and ${keys[keys.length - 1]}`;
}

function switchRule(v: PluginView, s: PluginsState): { disabled: boolean; hint: string } {
  if (s.safeMode) return { disabled: true, hint: SAFE_HINT };
  if (v.enabled) return { disabled: false, hint: "" };     // switching off is always allowed
  if (v.state === "damaged") return { disabled: true, hint: "This plugin is damaged and cannot be enabled." };
  if (v.state !== "ok") return { disabled: true, hint: "This plugin does not work with this version of Project Ops." };
  if (v.kind === "code" && s.restricted) return { disabled: true, hint: "Turn Restricted mode off to enable plugins that run code." };
  return { disabled: false, hint: "" };
}

function stateOf(v: PluginView, s: PluginsState, run: RunStatus | undefined): Pick<PluginRowModel, "stateText" | "stateTone"> {
  if (v.lastError) return { stateText: v.lastError, stateTone: "danger" };
  if (v.state === "damaged") return { stateText: v.reason, stateTone: "danger" };
  if (v.state !== "ok") return { stateText: v.reason, stateTone: "muted" };
  if (v.kind === "code" && v.enabled && s.restricted) {
    return { stateText: "Restricted mode is on, so this plugin does not run.", stateTone: "muted" };
  }
  if (run?.phase === "failed") return { stateText: run.error, stateTone: "danger" };
  return { stateText: "", stateTone: null };
}

export function pluginRowModel(v: PluginView, s: PluginsState, run: RunStatus | undefined): PluginRowModel {
  const rule = switchRule(v, s);
  const warnings = v.themes.reduce((sum, t) => sum + t.warnings, 0);
  const keys = run?.phase === "active" ? run.droppedKeys : [];
  return {
    badge: v.kind === "code" ? "Runs code" : "Data only",
    switchOn: v.enabled,
    switchDisabled: rule.disabled,
    switchHint: rule.hint,
    ...stateOf(v, s, run),
    warningsText: warnings > 0 ? `${plural(warnings, "contrast warning", "contrast warnings")}` : "",
    mainPartNote: v.hasMainPart ? "Its background part needs a later version of Project Ops." : "",
    timeText: run?.phase === "active" ? `Started in ${run.ms} ms` : run?.phase === "starting" ? "Starting…" : "",
    keysNote: keys.length === 0 ? ""
      : keys.length === 1 ? `The key ${keys[0]} is used by the app, so it was left off.`
      : `The keys ${listKeys(keys)} are used by the app, so they were left off.`,
  };
}

/** What a community row's button says and whether it works, with the reason when it does not. */
export function communityAction(c: CommunityPluginView, s: PluginsState): { label: string; disabled: boolean; hint: string } {
  const installed = c.installedVersion !== null;
  const label = installed && !c.update ? "Installed" : c.update ? `Update to ${c.version}` : "Install";
  if (installed && !c.update) return { label, disabled: true, hint: "" };
  if (s.safeMode) return { label, disabled: true, hint: SAFE_HINT };
  if (c.state === "needs-app") return { label, disabled: true, hint: c.reason };
  if (c.kind === "code" && s.restricted) return { label, disabled: true, hint: "Turn Restricted mode off to install plugins that run code." };
  return { label, disabled: false, hint: "" };
}

export function updatesText(list: readonly CommunityPluginView[]): string {
  const n = list.filter((c) => c.update).length;
  return n > 0 ? `Updates for ${plural(n, "plugin", "plugins")}` : "Every plugin is up to date";
}

export const SAFE_NOTICE =
  "Safe mode is on for this run. No plugin is loaded. You can switch every plugin off here; restart without safe mode to change anything else.";

/** The toast after "Switch every plugin off". */
export function switchedOffText(n: number): string {
  return n > 0 ? `${plural(n, "plugin", "plugins")} switched off. Restart without safe mode to use plugins again.` : "No plugin was switched on.";
}

export function sortPlugins(list: readonly PluginView[]): PluginView[] {
  return [...list].sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()) || a.id.localeCompare(b.id));
}

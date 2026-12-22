import type { ComponentType } from "react";
import { COMMAND_ID, SHELL_COMMANDS, type CommandSpec } from "../../../shared/commands";
import type { FeatureId } from "../../../shared/features";
import type { AppCommand, AppDefinition } from "../../apps/types";
import { PATHS } from "../../components/common/iconPaths";
import type { IconName } from "../../components/common/Icon";

export const MAX_APPS = 20;             // what the native menu accepts
export const MAX_APP_COMMANDS = 30;
export const FALLBACK_ICON: IconName = "package";
const MAX_TEXT = 60;

export interface PluginOwner { id: string; name: string }
export interface PluginScreenDef {
  name: string; icon: string; summary: string; component: ComponentType;
  commands?: readonly { id: string; label: string; keys?: readonly string[]; run: () => void }[];
}
export interface PluginCommandDef { id: string; label: string; run: () => void }
export interface PluginCommand extends CommandSpec { pluginId: string; run: () => void }
export interface PluginSettingsSection { pluginId: string; pluginName: string; title: string; component: ComponentType }
export interface PluginScreenEntry { owner: PluginOwner; seq: number; app: AppDefinition; droppedKeys: string[] }

const SHELL_KEYS = new Set(SHELL_COMMANDS.flatMap((c) => (c.keys ?? []).map((k) => k.toLowerCase())));

function text(owner: PluginOwner, what: string, value: unknown): string {
  if (typeof value !== "string" || !value.trim() || value.length > MAX_TEXT) {
    throw new Error(`${owner.name}: ${what} must be 1 to ${MAX_TEXT} characters.`);
  }
  return value;
}

function commandId(owner: PluginOwner, id: unknown): string {
  const full = `${owner.id}.${String(id)}`;
  if (typeof id !== "string" || !COMMAND_ID.test(full)) {
    throw new Error(`${owner.name}: a command id must use letters, digits and dashes.`);
  }
  return full;
}

export function toPluginApp(owner: PluginOwner, def: PluginScreenDef): { app: AppDefinition; droppedKeys: string[] } {
  const name = text(owner, "the screen name", def.name);
  const summary = text(owner, "the screen summary", def.summary);
  const cmds = def.commands ?? [];
  if (cmds.length > MAX_APP_COMMANDS) throw new Error(`${owner.name}: a screen may have at most ${MAX_APP_COMMANDS} commands.`);
  const ids = new Set<string>();
  const taken = new Set<string>();
  const droppedKeys: string[] = [];
  const commands: AppCommand[] = cmds.map((c) => {
    const id = commandId(owner, c.id);
    if (ids.has(id)) throw new Error(`${owner.name}: the command id "${c.id}" is used twice.`);
    ids.add(id);
    const keep: string[] = [];
    for (const k of c.keys ?? []) {
      const lower = String(k).toLowerCase();
      const chord = lower.length > 1 && lower.includes("+");
      if (chord || SHELL_KEYS.has(lower) || taken.has(lower)) { droppedKeys.push(k); continue; }
      taken.add(lower);
      keep.push(k);
    }
    return { id, label: text(owner, "a command label", c.label), group: owner.name, menu: false, ...(keep.length ? { keys: keep } : {}), run: c.run };
  });
  const icon = Object.hasOwn(PATHS, def.icon) ? (def.icon as IconName) : FALLBACK_ICON;
  return { app: { id: owner.id, name, icon, summary, component: def.component, commands, plugin: owner.id }, droppedKeys };
}

export function toPluginCommand(owner: PluginOwner, def: PluginCommandDef): PluginCommand {
  return { id: commandId(owner, def.id), label: text(owner, "a command label", def.label), group: owner.name, menu: false, pluginId: owner.id, run: def.run };
}

const byName = (a: string, b: string): number => a.localeCompare(b, undefined, { sensitivity: "base" });

export function orderPluginScreens(entries: readonly PluginScreenEntry[]): AppDefinition[] {
  return [...entries].sort((a, b) => byName(a.owner.name, b.owner.name) || a.seq - b.seq).map((e) => e.app);
}

/** Built-in apps whose feature is on (commands gated too), then plugin screens, then dev apps; capped at MAX_APPS. */
export function visibleApps(
  base: readonly AppDefinition[], dev: readonly AppDefinition[],
  featureOn: (id: FeatureId) => boolean, pluginScreens: readonly AppDefinition[],
): AppDefinition[] {
  const gate = (a: AppDefinition): AppDefinition => {
    const cmds = a.commands?.filter((c) => !c.feature || featureOn(c.feature));
    return cmds && cmds.length !== a.commands?.length ? { ...a, commands: cmds } : a;
  };
  const on = (list: readonly AppDefinition[]) => list.filter((a) => !a.feature || featureOn(a.feature)).map(gate);
  const b = on(base);
  const d = on(dev);
  const room = Math.max(0, MAX_APPS - b.length - d.length);
  return [...b, ...pluginScreens.slice(0, room), ...d];
}

/** Command id to handler for the commands that carry a `run`; a throw is caught and reported, never raised. */
export function pluginHandlers(
  cmds: readonly { id: string; run?: () => void }[], onError: (id: string, e: unknown) => void,
): Record<string, () => void> {
  const out: Record<string, () => void> = {};
  for (const c of cmds) {
    const run = c.run;
    if (!run) continue;
    out[c.id] = () => { try { run(); } catch (e) { onError(c.id, e); } };
  }
  return out;
}

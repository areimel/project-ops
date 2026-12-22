import { useSyncExternalStore } from "react";
import { isFeatureOn, type FeatureOverrides } from "../../../shared/features";
import { BASE_APPS, DEV_APPS } from "../../apps/registry";
import type { AppDefinition } from "../../apps/types";
import { getSettingsSnapshot, subscribeSettings } from "../../hooks/useSettings";
import {
  MAX_APP_COMMANDS, MAX_APPS, orderPluginScreens, toPluginApp, toPluginCommand, visibleApps,
  type PluginCommand, type PluginCommandDef, type PluginOwner, type PluginScreenDef, type PluginScreenEntry,
  type PluginSettingsSection,
} from "./registryModel";

const dev: readonly AppDefinition[] = __STYLEGUIDE__ ? DEV_APPS : [];

let screens: PluginScreenEntry[] = [];
let commands: { owner: PluginOwner; cmd: PluginCommand }[] = [];
let sections: { owner: PluginOwner; section: PluginSettingsSection }[] = [];
let seq = 0;
let version = 0;
let finished = false;
const listeners = new Set<() => void>();

let appsCache: { version: number; features: FeatureOverrides; apps: AppDefinition[] } | null = null;
let commandsCache: { version: number; list: PluginCommand[] } | null = null;
let sectionsCache: { version: number; list: PluginSettingsSection[] } | null = null;

function changed(): void {
  version++;
  for (const cb of [...listeners]) cb();
}

export function subscribeApps(cb: () => void): () => void {
  listeners.add(cb);
  const off = subscribeSettings(cb);
  return () => { listeners.delete(cb); off(); };
}

export function getApps(): AppDefinition[] {
  const features = getSettingsSnapshot().features;
  if (appsCache && appsCache.version === version && appsCache.features === features) return appsCache.apps;
  const apps = visibleApps(BASE_APPS, dev, (id) => isFeatureOn(id, features), orderPluginScreens(screens));
  appsCache = { version, features, apps };
  return apps;
}

export const useApps = (): AppDefinition[] => useSyncExternalStore(subscribeApps, getApps);

export function getPluginCommands(): PluginCommand[] {
  if (!commandsCache || commandsCache.version !== version) commandsCache = { version, list: commands.map((c) => c.cmd) };
  return commandsCache.list;
}
export function getPluginSettingsSections(): PluginSettingsSection[] {
  if (!sectionsCache || sectionsCache.version !== version) sectionsCache = { version, list: sections.map((s) => s.section) };
  return sectionsCache.list;
}
const subscribeOwn = (cb: () => void): (() => void) => { listeners.add(cb); return () => { listeners.delete(cb); }; };
export const usePluginCommands = (): PluginCommand[] => useSyncExternalStore(subscribeOwn, getPluginCommands);
export const usePluginSettingsSections = (): PluginSettingsSection[] => useSyncExternalStore(subscribeOwn, getPluginSettingsSections);

export function registerPluginScreen(owner: PluginOwner, def: PluginScreenDef): () => void {
  if (screens.some((s) => s.owner.id === owner.id)) throw new Error("This plugin already has a screen.");
  const { app, droppedKeys } = toPluginApp(owner, def);
  if (getApps().some((a) => a.id === app.id)) throw new Error(`${owner.name}: the id "${app.id}" is already used by another screen.`);
  if (BASE_APPS.length + dev.length + screens.length >= MAX_APPS) throw new Error("Project Ops has no room for another screen.");
  const entry: PluginScreenEntry = { owner, seq: seq++, app, droppedKeys };
  screens = [...screens, entry];
  changed();
  return () => {
    if (!screens.includes(entry)) return;
    screens = screens.filter((s) => s !== entry);
    changed();
  };
}

export function registerPluginCommand(owner: PluginOwner, def: PluginCommandDef): () => void {
  const cmd = toPluginCommand(owner, def);
  if (commands.some((c) => c.cmd.id === cmd.id)) throw new Error(`${owner.name}: the command id "${def.id}" is used twice.`);
  if (commands.filter((c) => c.owner.id === owner.id).length >= MAX_APP_COMMANDS) {
    throw new Error(`${owner.name}: a plugin may have at most ${MAX_APP_COMMANDS} commands.`);
  }
  const entry = { owner, cmd };
  commands = [...commands, entry];
  changed();
  return () => {
    if (!commands.includes(entry)) return;
    commands = commands.filter((c) => c !== entry);
    changed();
  };
}

export function registerSettingsSection(owner: PluginOwner, def: { title: string; component: PluginSettingsSection["component"] }): () => void {
  const title = typeof def.title === "string" ? def.title.trim() : "";
  if (!title || title.length > 60) throw new Error(`${owner.name}: a settings section title must be 1 to 60 characters.`);
  const entry = { owner, section: { pluginId: owner.id, pluginName: owner.name, title, component: def.component } };
  sections = [...sections, entry];
  changed();
  return () => {
    if (!sections.includes(entry)) return;
    sections = sections.filter((s) => s !== entry);
    changed();
  };
}

/** Keys a plugin screen asked for that the shell owns (or that repeat); shown in the plugin's row. */
export function droppedKeysOf(pluginId: string): string[] {
  return screens.find((s) => s.owner.id === pluginId)?.droppedKeys ?? [];
}

/** Called once by the plugin runner, in a `finally`, after every enabled plugin activated or failed. */
export function finishPluginActivation(): void {
  if (finished) return;
  finished = true;
  changed();
}
export const isActivationFinished = (): boolean => finished;
export const useActivationFinished = (): boolean => useSyncExternalStore(subscribeOwn, isActivationFinished);

/** Tests only. */
export function resetRegistry(): void {
  screens = []; commands = []; sections = []; seq = 0; finished = false;
  appsCache = null; commandsCache = null; sectionsCache = null;
  changed();
}

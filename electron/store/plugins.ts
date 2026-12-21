// Plugin rows, plugin data and the Restricted-mode marker over the app database. Main only.
// Reads work on a newer database; writes are skipped there (the file is read-only), except the two that
// the owner asked for by name, which say why they cannot be saved.
import { getDb, isDbNewer } from "./db";
import {
  clearPluginsIn, deletePluginRowIn, disableAllPluginsIn, getPluginDataIn, getPluginRowIn, isRestrictedIn, listPluginRowsIn, patchPluginRowIn,
  setPluginDataIn, setRestrictedIn, upsertPluginRowIn, type PluginRow,
} from "./pluginsCore";

export type { PluginRow };

export const NEWER_PLUGINS_MESSAGE =
  "Your data was saved by a newer version of Project Ops, so plugin changes cannot be saved. Update the app first.";

export const listPluginRows = (): PluginRow[] => listPluginRowsIn(getDb());
export const getPluginRow = (id: string): PluginRow | null => getPluginRowIn(getDb(), id);
export const getPluginData = (id: string): string | null => getPluginDataIn(getDb(), id);
export const isRestricted = (): boolean => isRestrictedIn(getDb());

export function upsertPluginRow(row: PluginRow): void {
  if (isDbNewer()) return;
  upsertPluginRowIn(getDb(), row);
}

/** False when there is no such row (or the file is newer and nothing was written). */
export function patchPluginRow(id: string, patch: Partial<Omit<PluginRow, "id">>): boolean {
  if (isDbNewer()) return false;
  return patchPluginRowIn(getDb(), id, patch);
}

/** Switching a plugin on or off must not look saved when it is not. */
export function setPluginEnabled(id: string, enabled: boolean): boolean {
  if (isDbNewer()) throw new Error(NEWER_PLUGINS_MESSAGE);
  return patchPluginRowIn(getDb(), id, { enabled });
}

export function deletePluginRow(id: string): void {
  if (isDbNewer()) return;
  deletePluginRowIn(getDb(), id);
}

export function setPluginData(id: string, json: string, now: number = Date.now()): void {
  if (isDbNewer()) return;
  setPluginDataIn(getDb(), id, json, now);
}

export function setRestricted(on: boolean): void {
  if (isDbNewer()) throw new Error(NEWER_PLUGINS_MESSAGE);
  setRestrictedIn(getDb(), on);
}

export function clearPlugins(): void {
  if (isDbNewer()) return;
  clearPluginsIn(getDb());
}

/** The safe-mode way out: every enabled plugin off. Throws when the file is newer, because nothing could be saved. */
export function disableAllPlugins(): number {
  if (isDbNewer()) throw new Error(NEWER_PLUGINS_MESSAGE);
  return disableAllPluginsIn(getDb());
}

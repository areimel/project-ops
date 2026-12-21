// SQL for the `plugins` and `plugin_data` tables and the Restricted-mode marker. Takes a database handle, never imports electron.
import type { DatabaseSync } from "node:sqlite";
import { getMeta, setMeta, transaction } from "./sql/dbCore";

const RESTRICTED_KEY = "plugins_restricted";
const COLS = "id, enabled, source, version, installed_at, last_error, starting, code_ok";

export interface PluginRow {
  id: string; enabled: boolean; source: "folder" | "community"; version: string;
  installedAt: number; lastError: string; starting: boolean;
  /** The owner agreed, in the "run code" prompt, that this plugin may run code. */
  codeOk: boolean;
}

interface Row {
  id: string; enabled: number; source: PluginRow["source"]; version: string; installed_at: number; last_error: string; starting: number; code_ok: number;
}

const toRow = (r: Row): PluginRow => ({
  id: r.id, enabled: r.enabled === 1, source: r.source, version: r.version,
  installedAt: r.installed_at, lastError: r.last_error, starting: r.starting === 1, codeOk: r.code_ok === 1,
});

export function listPluginRowsIn(db: DatabaseSync): PluginRow[] {
  return (db.prepare(`SELECT ${COLS} FROM plugins ORDER BY id`).all() as unknown as Row[]).map(toRow);
}

export function getPluginRowIn(db: DatabaseSync, id: string): PluginRow | null {
  const r = db.prepare(`SELECT ${COLS} FROM plugins WHERE id = ?`).get(id) as unknown as Row | undefined;
  return r === undefined ? null : toRow(r);
}

/** Insert or update in place: never REPLACE, which would delete the row and cascade away the plugin's data. */
export function upsertPluginRowIn(db: DatabaseSync, row: PluginRow): void {
  db.prepare(
    `INSERT INTO plugins (${COLS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET enabled = excluded.enabled, source = excluded.source, version = excluded.version,
       installed_at = excluded.installed_at, last_error = excluded.last_error, starting = excluded.starting, code_ok = excluded.code_ok`,
  ).run(row.id, row.enabled ? 1 : 0, row.source, row.version, row.installedAt, row.lastError, row.starting ? 1 : 0, row.codeOk ? 1 : 0);
}

const COLUMN: Record<string, string> = {
  enabled: "enabled", source: "source", version: "version", installedAt: "installed_at", lastError: "last_error", starting: "starting", codeOk: "code_ok",
};

/** Change the named fields of one row. False when there is no such row. */
export function patchPluginRowIn(db: DatabaseSync, id: string, patch: Partial<Omit<PluginRow, "id">>): boolean {
  const keys = Object.keys(patch).filter((k) => k in COLUMN && (patch as Record<string, unknown>)[k] !== undefined);
  if (keys.length === 0) return getPluginRowIn(db, id) !== null;
  const values = keys.map((k) => {
    const v = (patch as Record<string, unknown>)[k];
    return typeof v === "boolean" ? (v ? 1 : 0) : (v as string | number);
  });
  const set = keys.map((k) => `${COLUMN[k]} = ?`).join(", ");
  const res = db.prepare(`UPDATE plugins SET ${set} WHERE id = ?`).run(...values, id);
  return Number(res.changes) > 0;
}

/** Switch every enabled plugin off and clear the start marks; the rest of each row, the data and the folders stay. Returns how many were enabled. */
export function disableAllPluginsIn(db: DatabaseSync): number {
  return transaction(db, () => {
    const n = Number((db.prepare("SELECT COUNT(*) AS n FROM plugins WHERE enabled = 1").get() as { n: number }).n);
    db.prepare("UPDATE plugins SET enabled = 0, starting = 0 WHERE enabled = 1 OR starting = 1").run();
    return n;
  });
}

export function deletePluginRowIn(db: DatabaseSync, id: string): void {
  db.prepare("DELETE FROM plugins WHERE id = ?").run(id);
}

export function getPluginDataIn(db: DatabaseSync, id: string): string | null {
  const r = db.prepare("SELECT json FROM plugin_data WHERE plugin_id = ?").get(id) as { json: string } | undefined;
  return r === undefined ? null : r.json;
}

export function setPluginDataIn(db: DatabaseSync, id: string, json: string, now: number): void {
  db.prepare(
    `INSERT INTO plugin_data (plugin_id, json, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(plugin_id) DO UPDATE SET json = excluded.json, updated_at = excluded.updated_at`,
  ).run(id, json, now);
}

/** On unless the stored value is "0". */
export function isRestrictedIn(db: DatabaseSync): boolean {
  return getMeta(db, RESTRICTED_KEY) !== "0";
}

export function setRestrictedIn(db: DatabaseSync, on: boolean): void {
  setMeta(db, RESTRICTED_KEY, on ? "1" : "0");
}

/** Reset: both tables empty and Restricted mode is back on. */
export function clearPluginsIn(db: DatabaseSync): void {
  transaction(db, () => {
    db.prepare("DELETE FROM plugin_data").run();
    db.prepare("DELETE FROM plugins").run();
    db.prepare("DELETE FROM meta WHERE key = ?").run(RESTRICTED_KEY);
  });
}

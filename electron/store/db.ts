// The app's one database: userData/<packageName>.db, opened lazily, once. The pure parts are in sql/.
import { app } from "electron";
import { join } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { brand } from "../../shared/brand";
import { log } from "../features/logger";
import { runLegacyImport } from "./legacyImport";
import { moveAsideNewer, openStore } from "./sql/dbOpen";

let state: { db: DatabaseSync; newer: boolean } | null = null;
let closed = false;   // set by closeDb (shutdown): nothing reopens the file afterwards

const dbPath = (): string => join(app.getPath("userData"), `${brand.packageName}.db`);

function open(): { db: DatabaseSync; newer: boolean } {
  if (closed) throw new Error("The database is closed");
  if (state === null) {
    state = openStore(dbPath(), { now: () => Date.now(), warn: (m) => log.warn("db", m) });
    if (state.newer) log.warn("db", "The database was saved by a newer version of the app and is open read-only.");
    else {
      try { runLegacyImport(state.db); } catch (e) {
        // The import's transaction rolled back: the files stay unmarked and are tried again next launch.
        log.error("db", "The import of the old data files failed; it will be tried again next launch.", e);
      }
    }
  }
  return state;
}

export function getDb(): DatabaseSync {
  return open().db;
}

/** True when the file was saved by a newer version: opened read-only, never written. */
export function isDbNewer(): boolean {
  return open().newer;
}

/** Reset of a newer file: close it, move it aside (with -wal and -shm) and open a fresh one. */
export function resetNewerDb(): void {
  if (state !== null) {
    const { db } = state;
    state = null;
    try { db.close(); } catch { /* already closed */ }
  }
  moveAsideNewer(dbPath(), Date.now());
  open();
}

export function closeDb(): void {
  closed = true;
  if (state === null) return;
  const { db } = state;
  state = null;
  try { db.close(); } catch { /* already closed */ }
}

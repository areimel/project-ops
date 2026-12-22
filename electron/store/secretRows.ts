// One encrypted secret per owner row (safeStorage: the OS keyring), kept in its own table with ON DELETE CASCADE.
// Service tokens and AI profile keys are both this. Main only: no secret is ever in a record, a view, an export or a
// log. Direct SQL; an owner's update is a row UPDATE, so secrets survive edits.
import { safeStorage } from "electron";
import { isTokenShape } from "../../shared/usage/services";
import { log } from "../features/logger";
import { getDb, isDbNewer } from "./db";
import { keyringUsable, snapshotTokenRows, type StorageBackend } from "./tokensCore";

export interface SecretTable {
  table: string;
  idColumn: string;
  parent: string;    // the table `idColumn` refers to
  messages: { shape: string; keyring: string; gone: string; newer: string };
  logTag: string;
}

export function keyringAvailable(): boolean {
  const backend: StorageBackend | null = process.platform === "linux" && typeof safeStorage.getSelectedStorageBackend === "function"
    ? safeStorage.getSelectedStorageBackend() : null;
  return keyringUsable(safeStorage.isEncryptionAvailable(), process.platform, backend);
}

export function secretRows({ table, idColumn, parent, messages, logTag }: SecretTable) {
  return {
    has(id: string): boolean {
      return getDb().prepare(`SELECT 1 FROM ${table} WHERE ${idColumn} = ?`).get(id) !== undefined;
    },

    ids(): Set<string> {
      const rows = getDb().prepare(`SELECT ${idColumn} AS id FROM ${table}`).all() as { id: string }[];
      return new Set(rows.map((r) => r.id));
    },

    /** null deletes. Otherwise the shape and the keyring are checked, then the secret is encrypted and stored. */
    async set(id: string, value: string | null): Promise<void> {
      if (isDbNewer()) throw new Error(messages.newer);
      const db = getDb();
      if (value === null) {
        db.prepare(`DELETE FROM ${table} WHERE ${idColumn} = ?`).run(id);
        return;
      }
      if (!isTokenShape(value)) throw new Error(messages.shape);
      if (!keyringAvailable()) throw new Error(messages.keyring);
      const cipher = await safeStorage.encryptStringAsync(value);
      // The owner row may have been removed during the await: a foreign key failure then means "nothing to store for".
      try {
        db.prepare(`INSERT INTO ${table} (${idColumn}, cipher) VALUES (?, ?) ON CONFLICT(${idColumn}) DO UPDATE SET cipher = excluded.cipher`).run(id, cipher);
      } catch (e) {
        log.warn(logTag, "A secret could not be stored (its owner is gone?).", e instanceof Error ? e.message : String(e));
        throw new Error(messages.gone);
      }
    },

    /** The decrypted secret, or null when there is none or it cannot be decrypted (logged without the secret). */
    async get(id: string): Promise<string | null> {
      const row = getDb().prepare(`SELECT cipher FROM ${table} WHERE ${idColumn} = ?`).get(id) as { cipher: Uint8Array } | undefined;
      if (row === undefined) return null;
      try {
        const out = await safeStorage.decryptStringAsync(Buffer.from(row.cipher));
        return out.result;
      } catch (e) {
        log.warn(logTag, "A stored secret could not be decrypted.", e instanceof Error ? e.message : "unknown error");
        return null;
      }
    },

    /** Reset: every secret goes (an owner delete cascades too). */
    clear(): void {
      if (isDbNewer()) return;   // a newer file is moved aside whole by resetData
      getDb().prepare(`DELETE FROM ${table}`).run();
    },

    /** For a failed import: the rows as stored now, and the function that restores them. */
    snapshot(): () => void {
      return isDbNewer() ? () => undefined : snapshotTokenRows(getDb(), table, idColumn, parent);
    },
  };
}

// API tokens for live usage, one encrypted blob per service in `service_tokens` (safeStorage: the OS keyring).
// Main only: no token is ever in a record, a view, an export or a log. Direct SQL; rows go with their service
// (ON DELETE CASCADE), and a service update is a row UPDATE, so tokens survive edits.
import { safeStorage } from "electron";
import { SERVICE_MESSAGES, isTokenShape } from "../../shared/usage/services";
import { log } from "../features/logger";
import { getDb, isDbNewer } from "./db";
import { keyringUsable, snapshotTokenRows, type StorageBackend } from "./tokensCore";

const NEWER = "These services were saved by a newer version of the app. Update the app to open them.";

export function keyringAvailable(): boolean {
  const backend: StorageBackend | null = process.platform === "linux" && typeof safeStorage.getSelectedStorageBackend === "function"
    ? safeStorage.getSelectedStorageBackend() : null;
  return keyringUsable(safeStorage.isEncryptionAvailable(), process.platform, backend);
}

export function hasToken(id: string): boolean {
  return getDb().prepare("SELECT 1 FROM service_tokens WHERE service_id = ?").get(id) !== undefined;
}

export function tokenIds(): Set<string> {
  const rows = getDb().prepare("SELECT service_id FROM service_tokens").all() as { service_id: string }[];
  return new Set(rows.map((r) => r.service_id));
}

/** null deletes. Otherwise the shape and the keyring are checked, then the token is encrypted and stored. */
export async function setToken(id: string, token: string | null): Promise<void> {
  if (isDbNewer()) throw new Error(NEWER);
  const db = getDb();
  if (token === null) {
    db.prepare("DELETE FROM service_tokens WHERE service_id = ?").run(id);
    return;
  }
  if (!isTokenShape(token)) throw new Error(SERVICE_MESSAGES.token);
  if (!keyringAvailable()) throw new Error(SERVICE_MESSAGES.keyring);
  const cipher = await safeStorage.encryptStringAsync(token);
  // The service may have been removed during the await: a foreign key failure then means "nothing to store for".
  try {
    db.prepare("INSERT INTO service_tokens (service_id, cipher) VALUES (?, ?) ON CONFLICT(service_id) DO UPDATE SET cipher = excluded.cipher").run(id, cipher);
  } catch (e) {
    log.warn("tokens", "A token could not be stored (the service is gone?).", e instanceof Error ? e.message : String(e));
    throw new Error("That service no longer exists.");
  }
}

/** The decrypted token, or null when there is none or it cannot be decrypted (logged without the token). */
export async function getToken(id: string): Promise<string | null> {
  const row = getDb().prepare("SELECT cipher FROM service_tokens WHERE service_id = ?").get(id) as { cipher: Uint8Array } | undefined;
  if (row === undefined) return null;
  try {
    const out = await safeStorage.decryptStringAsync(Buffer.from(row.cipher));
    return out.result;
  } catch (e) {
    log.warn("tokens", "A stored token could not be decrypted.", e instanceof Error ? e.message : "unknown error");
    return null;
  }
}

/** Reset: every token goes (a service delete cascades too; this covers rows whose service rows were cleared first). */
export function clearTokens(): void {
  if (isDbNewer()) return;   // a newer file is moved aside whole by resetData
  getDb().prepare("DELETE FROM service_tokens").run();
}

/** For a failed import: the token rows as stored now, and the function that restores them. */
export function snapshotTokens(): () => void {
  return isDbNewer() ? () => undefined : snapshotTokenRows(getDb());
}

import type { DatabaseSync } from "node:sqlite";
// Pure rules for the secret stores: when the keyring is trustworthy. Secrets themselves never pass through here.
export type StorageBackend = "basic_text" | "gnome_libsecret" | "kwallet" | "kwallet5" | "kwallet6" | "unknown";

/**
 * Encryption counts as available only with a real keyring: on Linux, `basic_text` (a hard-coded key) and
 * `unknown` are not safe places for an API token. `backend` is null off Linux.
 */
export function keyringUsable(encryptionAvailable: boolean, platform: string, backend: StorageBackend | null): boolean {
  if (!encryptionAvailable) return false;
  if (platform !== "linux") return true;
  return backend !== null && backend !== "basic_text" && backend !== "unknown";
}

/**
 * Copies every secret row (cipher blobs, never decrypted; `service_tokens` unless named) and returns a function that
 * puts back the ones whose owner row exists again. A failed import uses it: replacing the owners cascades their
 * secrets away. The names are constants from the code, never input.
 */
export function snapshotTokenRows(db: DatabaseSync, table = "service_tokens", idColumn = "service_id", parent = "services"): () => void {
  const rows = db.prepare(`SELECT ${idColumn} AS id, cipher FROM ${table}`).all() as { id: string; cipher: Uint8Array }[];
  return () => {
    const put = db.prepare(`INSERT OR IGNORE INTO ${table} (${idColumn}, cipher) SELECT ?, ? WHERE EXISTS (SELECT 1 FROM ${parent} WHERE id = ?)`);
    for (const r of rows) put.run(r.id, r.cipher, r.id);
  };
}

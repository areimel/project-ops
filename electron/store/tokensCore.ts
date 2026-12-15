import type { DatabaseSync } from "node:sqlite";
// Pure rules for the token store: when the keyring is trustworthy. Tokens themselves never pass through here.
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
 * Copies every `service_tokens` row as stored (cipher blobs, never decrypted) and returns a function that puts back
 * the ones whose service exists again. A failed import uses it: replacing the services cascades their tokens away.
 */
export function snapshotTokenRows(db: DatabaseSync): () => void {
  const rows = db.prepare("SELECT service_id, cipher FROM service_tokens").all() as { service_id: string; cipher: Uint8Array }[];
  return () => {
    const put = db.prepare("INSERT OR IGNORE INTO service_tokens (service_id, cipher) SELECT ?, ? WHERE EXISTS (SELECT 1 FROM services WHERE id = ?)");
    for (const r of rows) put.run(r.service_id, r.cipher, r.service_id);
  };
}

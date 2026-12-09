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

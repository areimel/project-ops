// API tokens for live usage, one encrypted blob per service in `service_tokens` (see secretRows.ts). Main only:
// no token is ever in a record, a view, an export or a log.
import { SERVICE_MESSAGES } from "../../shared/usage/services";
import { secretRows } from "./secretRows";

export { keyringAvailable } from "./secretRows";

const rows = secretRows({
  table: "service_tokens", idColumn: "service_id", parent: "services", logTag: "tokens",
  messages: {
    shape: SERVICE_MESSAGES.token,
    keyring: SERVICE_MESSAGES.keyring,
    gone: "That service no longer exists.",
    newer: "These services were saved by a newer version of the app. Update the app to open them.",
  },
});

export const hasToken = (id: string): boolean => rows.has(id);
export const tokenIds = (): Set<string> => rows.ids();
export const setToken = (id: string, token: string | null): Promise<void> => rows.set(id, token);
export const getToken = (id: string): Promise<string | null> => rows.get(id);
export const clearTokens = (): void => rows.clear();
export const snapshotTokens = (): (() => void) => rows.snapshot();

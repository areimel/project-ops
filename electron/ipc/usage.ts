import type { ServicePatch } from "../../shared/usage/services";
import { SERVICE_LIMITS } from "../../shared/usage/services";
import { create, listViews, open, remove, setServiceToken, update } from "../features/usage";
import { refresh, refreshState } from "../features/usageRun";
import { handle, type Check } from "./handle";
import { v } from "./validate";

// The patch is the one raw argument and goes straight into healServicePatch (features/usage.ts). A token is a
// bounded string, shape-checked in the store. Everything else addresses a service by record id; no URL or host.
const patch = v.raw as Check<ServicePatch>;

export function register(): void {
  handle("usage:list", v.none, () => listViews());
  handle("usage:create", v.args(patch), (raw) => create(raw));
  handle("usage:update", v.args(v.recordId, patch), (id, raw) => update(id, raw));
  handle("usage:remove", v.args(v.recordId), (id) => remove(id));
  handle("usage:set-token", v.args(v.recordId, v.nullable(v.string({ max: SERVICE_LIMITS.token }))), (id, token) => setServiceToken(id, token));
  handle("usage:refresh", v.args(v.nullable(v.recordId)), (id) => refresh(id));
  handle("usage:refresh-state", v.none, () => refreshState());
  handle("usage:open", v.args(v.recordId), (id) => open(id));
}

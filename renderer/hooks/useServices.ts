import { useSyncExternalStore } from "react";
import type { ServicePatch, ServiceView, UsageRefreshState } from "../../shared/usage/services";
import { createPushStore } from "./pushStore";

const store = createPushStore<ServiceView[]>({
  load: () => window.app.invoke("usage:list"),
  subscribe: (onPush) => window.app.on("usage:changed", onPush),
  initial: [],
});

const refreshStore = createPushStore<UsageRefreshState>({
  load: () => window.app.invoke("usage:refresh-state"),
  subscribe: (onPush) => window.app.on("usage:refresh-state-changed", onPush),
  initial: { running: false, lastRunAt: null, nextRunAt: null },
});

const api = {
  reload: () => store.reload(),
  create: (patch: ServicePatch): Promise<ServiceView> => window.app.invoke("usage:create", patch),
  update: (id: string, patch: ServicePatch): Promise<ServiceView> => window.app.invoke("usage:update", id, patch),
  remove: (id: string): Promise<void> => window.app.invoke("usage:remove", id),
  /** A token goes to main once and is never read back; null removes it. */
  setToken: (id: string, token: string | null): Promise<void> => window.app.invoke("usage:set-token", id, token),
  /** One service, or null for every live service that has a token. */
  refresh: (id: string | null): Promise<void> => window.app.invoke("usage:refresh", id),
  open: (id: string): Promise<void> => window.app.invoke("usage:open", id),
};

/** The owner's services and their meters; the list changes only when main pushes `usage:changed`. */
export function useServices(): {
  services: ServiceView[]; status: "loading" | "ready" | "error"; error: string | null;
} & typeof api {
  const snap = useSyncExternalStore(store.subscribe, store.getSnapshot);
  return { services: snap.value, status: snap.status, error: snap.error, ...api };
}

/** Whether a refresh is running and when the last and next ones are; follows `usage:refresh-state-changed`. */
export function useUsageRefreshState(): UsageRefreshState {
  return useSyncExternalStore(refreshStore.subscribe, refreshStore.getSnapshot).value;
}

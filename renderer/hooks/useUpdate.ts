import { useSyncExternalStore } from "react";
import { IDLE_UPDATE, type UpdateState } from "../../shared/update";
import { createPushStore } from "./pushStore";

const store = createPushStore<UpdateState>({
  load: () => window.app.invoke("update:state"),
  subscribe: (onPush) => window.app.on("update:state-changed", onPush),
  initial: IDLE_UPDATE,
});

/** The update actions. Every one is about the release main already knows; none takes a version or a URL. */
export const updateApi = {
  check: (): Promise<void> => window.app.invoke("update:check"),
  download: (): Promise<void> => window.app.invoke("update:download"),
  install: (): Promise<void> => window.app.invoke("update:install"),
  openRelease: (): Promise<void> => window.app.invoke("update:open-release"),
  /** Main writes the fallback's terminal commands to the clipboard. */
  copyCommands: (): Promise<void> => window.app.invoke("update:copy-commands"),
};

/** Where the app's own update stands; follows `update:state-changed`. IDLE_UPDATE (no notice) until main answers. */
export function useUpdate(): { state: UpdateState } & typeof updateApi {
  const state = useSyncExternalStore(store.subscribe, store.getSnapshot).value;
  return { state, ...updateApi };
}

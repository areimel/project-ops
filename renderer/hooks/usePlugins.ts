import { useSyncExternalStore } from "react";
import type { ActivationReport, CommunityPluginView, PluginsState, PluginView } from "../../shared/plugins/view";
import type { PluginThemeView } from "../../shared/plugins/themes";
import { createPushStore } from "./pushStore";

// The push carries null, so each push reloads its store; nothing is asked of main until something subscribes.
const listStore = createPushStore<PluginView[]>({
  load: () => window.app.invoke("plugins:list"),
  subscribe: () => window.app.on("plugins:changed", () => { void listStore.reload(); }),
  initial: [],
});

const themesStore = createPushStore<PluginThemeView[]>({
  load: () => window.app.invoke("plugins:themes"),
  subscribe: () => window.app.on("plugins:changed", () => { void themesStore.reload(); }),
  initial: [],
});

const stateStore = createPushStore<PluginsState>({
  load: () => window.app.invoke("plugins:state"),
  subscribe: () => window.app.on("plugins:changed", () => { void stateStore.reload(); }),
  initial: { restricted: true, safeMode: false },
});

export const pluginStores = { list: listStore, state: stateStore };

export const pluginsApi = {
  async setRestricted(on: boolean): Promise<PluginsState> {
    const next = await window.app.invoke("plugins:set-restricted", on);
    stateStore.set(next);
    return next;
  },
  setEnabled: (id: string, on: boolean): Promise<void> => window.app.invoke("plugins:set-enabled", id, on),
  installFolder: (): Promise<{ id: string; name: string } | null> => window.app.invoke("plugins:install-folder"),
  remove: (id: string): Promise<void> => window.app.invoke("plugins:remove", id),
  disableAll: (): Promise<number> => window.app.invoke("plugins:disable-all"),
  openFolder: (): Promise<void> => window.app.invoke("plugins:open-folder"),
  openAuthor: (id: string): Promise<void> => window.app.invoke("plugins:open-author", id),
  community: (): Promise<CommunityPluginView[]> => window.app.invoke("plugins:community"),
  communityInstall: (id: string): Promise<void> => window.app.invoke("plugins:community-install", id),
  dataGet: (id: string): Promise<unknown> => window.app.invoke("plugins:data-get", id),
  dataSet: (id: string, value: unknown): Promise<void> => window.app.invoke("plugins:data-set", id, value),
  activation: (id: string, report: ActivationReport, message: string): Promise<void> =>
    window.app.invoke("plugins:activation", id, report, message),
};

/** Every plugin main knows (damaged ones too); follows `plugins:changed`. */
export function usePlugins(): { plugins: PluginView[]; status: "loading" | "ready" | "error"; error: string | null } {
  const snap = useSyncExternalStore(listStore.subscribe, listStore.getSnapshot);
  return { plugins: snap.value, status: snap.status, error: snap.error };
}

/** Themes of enabled, compatible plugins. */
export function usePluginThemes(): PluginThemeView[] {
  return useSyncExternalStore(themesStore.subscribe, themesStore.getSnapshot).value;
}

/** False until the first `plugins:themes` answer has arrived. */
export function usePluginThemesLoaded(): boolean {
  return useSyncExternalStore(themesStore.subscribe, () => themesStore.getSnapshot().status !== "loading");
}

export function usePluginsState(): PluginsState {
  return useSyncExternalStore(stateStore.subscribe, stateStore.getSnapshot).value;
}

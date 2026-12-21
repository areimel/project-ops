import { useCallback, useSyncExternalStore } from "react";
import { defaultSettings, type Settings } from "../../shared/settings";
import { errorMessage } from "../utils/errorMessage";
import { createPushStore } from "./pushStore";

/** Defaults until `settings:get` resolves; then follows `settings:changed`. */
const store = createPushStore<Settings>({
  load: () => window.app.invoke("settings:get"),
  subscribe: (onPush) => window.app.on("settings:changed", onPush),
  initial: defaultSettings(),
});

// Who hears a failed save (the shell shows it as a toast). Main changes nothing when a save fails, so the
// controls keep showing the saved value; the owner still has to be told the change did not happen.
const saveFailedListeners = new Set<(message: string) => void>();

export function onSettingsSaveFailed(cb: (message: string) => void): () => void {
  saveFailedListeners.add(cb);
  return () => { saveFailedListeners.delete(cb); };
}

async function patchSettings(patch: Partial<Settings>): Promise<void> {
  try {
    store.set(await window.app.invoke("settings:set", patch));
  } catch (e) {
    const message = errorMessage(e);
    for (const cb of [...saveFailedListeners]) cb(message);
    throw e;
  }
}

export function useSettings(): [Settings, (patch: Partial<Settings>) => Promise<void>] {
  return [useSyncExternalStore(store.subscribe, () => store.getSnapshot().value), patchSettings];
}

/** False until `settings:get` has answered (or failed); until then the values are defaults. */
export function useSettingsLoaded(): boolean {
  return useSyncExternalStore(store.subscribe, () => store.getSnapshot().status !== "loading");
}

export function useSetting<K extends keyof Settings>(key: K): [Settings[K], (value: Settings[K]) => void] {
  const value = useSyncExternalStore(store.subscribe, () => store.getSnapshot().value[key]);
  const setValue = useCallback((v: Settings[K]) => {
    patchSettings({ [key]: v } as Partial<Settings>).catch((e: unknown) => console.error(`Could not save ${key}:`, e));
  }, [key]);
  return [value, setValue];
}

/** For code outside React (the shell's registry): the current settings and a change subscription. */
export const getSettingsSnapshot = (): Settings => store.getSnapshot().value;
export const subscribeSettings = (cb: () => void): (() => void) => store.subscribe(cb);

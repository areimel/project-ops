import { useSyncExternalStore } from "react";
import type { AiProfilePatch, AiProfileView } from "../../shared/ai/profiles";
import type { AiTestResult } from "../../shared/ai/request";
import { createPushStore } from "./pushStore";

const profileStore = createPushStore<AiProfileView[]>({
  load: () => window.app.invoke("ai:profiles"),
  subscribe: (onPush) => window.app.on("ai:profiles-changed", onPush),
  initial: [],
});

export const aiApi = {
  createProfile: (patch: AiProfilePatch): Promise<AiProfileView> => window.app.invoke("ai:profile-create", patch),
  updateProfile: (id: string, patch: AiProfilePatch): Promise<AiProfileView> => window.app.invoke("ai:profile-update", id, patch),
  removeProfile: (id: string): Promise<void> => window.app.invoke("ai:profile-remove", id),
  /** A key goes to main once and is never read back; null removes it. */
  setKey: (id: string, key: string | null): Promise<void> => window.app.invoke("ai:profile-set-key", id, key),
  testProfile: (id: string): Promise<AiTestResult> => window.app.invoke("ai:profile-test", id),
};

/** The owner's AI profiles; the list changes only when main pushes `ai:profiles-changed`. */
export function useAiProfiles(): { profiles: AiProfileView[]; status: "loading" | "ready" | "error"; error: string | null } {
  const snap = useSyncExternalStore(profileStore.subscribe, profileStore.getSnapshot);
  return { profiles: snap.value, status: snap.status, error: snap.error };
}

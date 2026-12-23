// The main-only AI profiles collection and their API keys (one encrypted blob each in `ai_profile_keys`, see
// secretRows.ts). The page reaches them only through the ai:profile-* handlers; no key is ever read back to it.
import { AI_PROFILE_MESSAGES, aiProfileSpec, type AiProfileFields } from "../../shared/ai/profiles";
import { openCollection, type Collection } from "./collection";
import { secretRows } from "./secretRows";

export const aiProfilesStore = (): Collection<AiProfileFields> => openCollection(aiProfileSpec);

const keys = secretRows({
  table: "ai_profile_keys", idColumn: "profile_id", parent: "ai_profiles", logTag: "ai-keys",
  messages: {
    shape: AI_PROFILE_MESSAGES.key,
    keyring: AI_PROFILE_MESSAGES.keyring,
    gone: AI_PROFILE_MESSAGES.gone,
    newer: "These AI profiles were saved by a newer version of the app. Update the app to open them.",
  },
});

export const hasAiKey = (id: string): boolean => keys.has(id);
export const aiKeyIds = (): Set<string> => keys.ids();
export const setAiKey = (id: string, key: string | null): Promise<void> => keys.set(id, key);
export const getAiKey = (id: string): Promise<string | null> => keys.get(id);
export const clearAiKeys = (): void => keys.clear();
export const snapshotAiKeys = (): (() => void) => keys.snapshot();

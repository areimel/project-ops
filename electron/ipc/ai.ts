// The profile and generic text channels of the AI integration (chat and the news agent register their own). The
// patch and the request are the raw arguments and are healed in the feature code. A key is a bounded string,
// shape-checked in the store, and no channel returns it.
import type { AiProfilePatch } from "../../shared/ai/profiles";
import type { AiTextRequest } from "../../shared/ai/request";
import { SERVICE_LIMITS } from "../../shared/usage/services";
import { createProfile, listProfiles, removeProfile, setProfileKey, testProfile, updateProfile } from "../features/ai/profiles";
import { generateText, startStream, stopStream } from "../features/ai/text";
import { handle, type Check } from "./handle";
import { v } from "./validate";

const patch = v.raw as Check<AiProfilePatch>;
const request = v.raw as Check<AiTextRequest>;
const key = v.nullable(v.string({ max: SERVICE_LIMITS.token }));

export function register(): void {
  handle("ai:profiles", v.none, () => listProfiles());
  handle("ai:profile-create", v.args(patch), (raw) => createProfile(raw));
  handle("ai:profile-update", v.args(v.recordId, patch), (id, raw) => updateProfile(id, raw));
  handle("ai:profile-remove", v.args(v.recordId), (id) => removeProfile(id));
  handle("ai:profile-set-key", v.args(v.recordId, key), (id, value) => setProfileKey(id, value));
  handle("ai:profile-test", v.args(v.recordId), (id) => testProfile(id));
  handle("ai:generate", v.args(request), (raw) => generateText(raw));
  handle("ai:stream-start", v.args(v.aiRequestId, request), (id, raw) => startStream(id, raw));
  handle("ai:stream-stop", v.args(v.aiRequestId), (id) => stopStream(id));
}

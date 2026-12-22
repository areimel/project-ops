// The AI profiles feature: what electron/ipc/ai.ts calls, and `targetFor`, which every module uses to get the
// profile and key for a job. Patches from the page are untrusted and healed here. A key goes in and never comes
// back, and it never outlives the address it was entered for. The page is told of changes by an explicit push,
// because a key change writes no record.
import {
  AI_LIMITS, AI_PROFILE_MESSAGES, aiProfilePatchProblem, healAiProfilePatch, toAiProfileView, type AiProfileView,
} from "../../../shared/ai/profiles";
import { AI_REQUEST_MESSAGES, type AiTestResult } from "../../../shared/ai/request";
import type { AiRoleId } from "../../../shared/ai/roles";
import { isFeatureOn } from "../../../shared/features";
import { isSuperseded } from "../../../shared/superseded";
import { emit } from "../../ipc/handle";
import { aiKeyIds, aiProfilesStore, getAiKey, hasAiKey, setAiKey } from "../../store/aiProfiles";
import { getSettings, onSettingsChanged } from "../../store/settings";
import { log } from "../logger";
import type { AiTarget } from "./aiCore";
import { generateWith, invalidateAi } from "./aiRun";
import { dropsKey, pickProfileId, sameDestination, switchedOff, testReply } from "./profilesCore";

const CHANGED = "That profile changed while the request was starting. Try again.";
const TEST_PROMPT = "Reply with the single word: ready";
const TEST_TOKENS = 16;

export const aiOn = (): boolean => isFeatureOn("ai", getSettings().features);

export function listProfiles(): AiProfileView[] {
  const keys = aiKeyIds();
  return aiProfilesStore().list().map((r) => toAiProfileView(r, keys.has(r.id)));
}

/** Also for import and reset. A failure is logged: the change it reports has already happened. */
export function pushProfiles(): void {
  try { emit("ai:profiles-changed", listProfiles()); } catch (e) {
    log.warn("ai", "Could not send the profiles to the page.", e instanceof Error ? e.message : String(e));
  }
}

function existing(id: string) {
  const rec = aiProfilesStore().get(id);
  if (!rec) throw new Error(AI_PROFILE_MESSAGES.gone);
  return rec;
}

function check(problem: string | null): void {
  if (problem) throw new Error(problem);
}

export function createProfile(raw: unknown): AiProfileView {
  const store = aiProfilesStore();
  if (store.list().length >= AI_LIMITS.max) throw new Error(AI_PROFILE_MESSAGES.full);
  check(aiProfilePatchProblem(raw, true));
  const view = toAiProfileView(store.create(healAiProfilePatch(raw)), false);
  pushProfiles();
  return view;
}

export async function updateProfile(id: string, raw: unknown): Promise<AiProfileView> {
  const current = existing(id);
  check(aiProfilePatchProblem(raw, false, current.provider));
  const { provider: _fixed, ...patch } = healAiProfilePatch(raw);
  // The key goes first, so there is no moment where the new address has the old key.
  if (dropsKey(current, patch)) await setAiKey(id, null);
  try {
    return toAiProfileView(aiProfilesStore().update(id, patch), hasAiKey(id));
  } finally {
    pushProfiles();
  }
}

export async function removeProfile(id: string): Promise<void> {
  aiProfilesStore().remove(id);   // the key row cascades
  pushProfiles();
}

/** null removes the key. */
export async function setProfileKey(id: string, key: string | null): Promise<void> {
  const before = existing(id);
  await setAiKey(id, key);
  // Encrypting takes a moment; a key stored after the address moved would be sent to the new one.
  const after = aiProfilesStore().get(id);
  if (key !== null && after && !sameDestination(before, after)) {
    await setAiKey(id, null);
    pushProfiles();
    throw new Error(CHANGED);
  }
  pushProfiles();
}

/**
 * The profile and key for one call. `profileId` wins when it exists; else the role's profile, the default, the
 * first. Throws an owner-readable error when AI is off or no profile is set up.
 */
export async function targetFor(want: { profileId?: string; role: AiRoleId }): Promise<AiTarget> {
  if (!aiOn()) throw new Error(AI_REQUEST_MESSAGES.off);
  const { aiRoles, aiDefaultProfile } = getSettings();
  const ids = aiProfilesStore().list().map((p) => p.id);
  const id = pickProfileId(want, aiRoles, aiDefaultProfile, ids);
  const before = id === null ? null : aiProfilesStore().get(id);
  if (!before) throw new Error(AI_REQUEST_MESSAGES.noProfile);
  const key = await getAiKey(before.id);
  if (!aiOn()) throw new Error(AI_REQUEST_MESSAGES.off);
  const profile = aiProfilesStore().get(before.id);
  if (!profile || !sameDestination(before, profile)) throw new Error(CHANGED);
  return { profile, key };
}

/** One short request to this profile and no other. A provider's failure is a result, not an error. */
export async function testProfile(id: string): Promise<AiTestResult> {
  existing(id);
  const target = await targetFor({ profileId: id, role: "plugins" });
  if (target.profile.id !== id) throw new Error(AI_PROFILE_MESSAGES.gone);
  const started = Date.now();
  try {
    const text = await generateWith(target, { prompt: TEST_PROMPT, maxOutputTokens: TEST_TOKENS });
    return { ok: true, text: testReply(text), ms: Date.now() - started };
  } catch (e) {
    if (isSuperseded(e)) throw e;
    return { ok: false, text: e instanceof Error ? e.message : String(e), ms: Date.now() - started };
  }
}

let initialised = false;
const chatOff = new Set<() => void>();

/** For the chat module, which imports this file (so it is told, not imported). */
export function onAiChatOff(cb: () => void): void { chatOff.add(cb); }

/** Stops running calls and chat turns when their feature is switched off. Once, after app ready. */
export function initAi(): void {
  if (initialised) return;
  initialised = true;
  let flags = getSettings().features;
  onSettingsChanged(() => {
    const next = getSettings().features;
    const off = switchedOff(flags, next);
    flags = next;
    if (off.ai) invalidateAi();
    if (off.chat) for (const cb of chatOff) cb();
  });
}

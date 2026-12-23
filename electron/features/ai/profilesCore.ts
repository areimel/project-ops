// The pure part of the profiles feature: which profile a request uses, when a change of address costs a profile its
// key, whether a profile moved while a request was being prepared, and the one line a test shows.
import { isFeatureOn, type FeatureId, type FeatureOverrides } from "../../../shared/features";
import { aiOriginChanged } from "../../../shared/ai/address";
import type { AiProfileFields, AiProfilePatch } from "../../../shared/ai/profiles";
import { resolveProfileId, type AiRoleId, type AiRoleMap } from "../../../shared/ai/roles";

export const TEST_REPLY_MAX = 200;

/** An explicit profile that exists wins; else the role's, the default, the first. Null with no profiles. */
export function pickProfileId(
  want: { profileId?: string; role: AiRoleId }, roles: AiRoleMap, defaultId: string | null, ids: readonly string[],
): string | null {
  if (want.profileId !== undefined && ids.includes(want.profileId)) return want.profileId;
  return resolveProfileId(want.role, roles, defaultId, ids);
}

/** True when saving `patch` must delete the stored key first: it was entered for another scheme, host or port. */
export function dropsKey(current: Pick<AiProfileFields, "baseUrl">, patch: AiProfilePatch): boolean {
  return patch.baseUrl !== undefined && aiOriginChanged(current.baseUrl, patch.baseUrl);
}

/** True when a key read for `before` may still be sent for `after`. */
export function sameDestination(
  before: Pick<AiProfileFields, "provider" | "baseUrl">, after: Pick<AiProfileFields, "provider" | "baseUrl">,
): boolean {
  return before.provider === after.provider && before.baseUrl === after.baseUrl;
}

/** A model's test reply as one short line. */
export function testReply(text: string): string {
  const line = text.replace(/[\s\u0000-\u001f\u007f-\u009f]+/g, " ").trim();
  if (line === "") return "The model answered with no text.";
  return line.length > TEST_REPLY_MAX ? `${line.slice(0, TEST_REPLY_MAX - 1)}…` : line;
}

/**
 * What a settings change just switched off: `ai` ends every model call, `chat` every running chat turn (also true
 * when `ai` took it down). The news agent watches its own flag (newsAgent.ts).
 */
export function switchedOff(before: FeatureOverrides, after: FeatureOverrides): { ai: boolean; chat: boolean } {
  const went = (id: FeatureId): boolean => isFeatureOn(id, before) && !isFeatureOn(id, after);
  return { ai: went("ai"), chat: went("ai-chat") };
}

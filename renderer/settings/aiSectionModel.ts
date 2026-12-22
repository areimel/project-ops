// The pure choices of Settings > AI: row badges and texts, the role and hour options.
import { aiHost } from "../../shared/ai/address";
import { AI_LIMITS, AI_PROFILE_MESSAGES, aiPreset, type AiProfileView, type AiProvider } from "../../shared/ai/profiles";
import { AI_ROLES, resolveProfileId, type AiRoleDef, type AiRoleId, type AiRoleMap } from "../../shared/ai/roles";

export const PROVIDER_NAMES: Record<AiProvider, string> = {
  "openai-compatible": "OpenAI-compatible", anthropic: "Anthropic", openai: "OpenAI", google: "Google",
};

/** The preset's name, else the provider's ("custom" says what it speaks, which the provider name does). */
export function providerText(p: Pick<AiProfileView, "preset" | "provider">): string {
  const preset = p.preset === "custom" ? null : aiPreset(p.preset);
  return preset?.name ?? PROVIDER_NAMES[p.provider];
}

export const hostText = (baseUrl: string): string => aiHost(baseUrl) || "Provider's own address";

/** A preset says whether its server wants a key; without one, the hosted providers do. */
export function needsKey(p: Pick<AiProfileView, "preset" | "provider">): boolean {
  return aiPreset(p.preset)?.needsKey ?? p.provider !== "openai-compatible";
}

/** The profile a job with no choice of its own uses. */
export const defaultProfileId = (defaultId: string | null, ids: readonly string[]): string | null =>
  resolveProfileId("chat", {}, defaultId, ids);

export interface ProfileRow {
  id: string; name: string; provider: string; model: string; host: string; isDefault: boolean; missingKey: boolean;
}

export function profileRows(profiles: readonly AiProfileView[], defaultId: string | null): ProfileRow[] {
  const def = defaultProfileId(defaultId, profiles.map((p) => p.id));
  return profiles.map((p) => ({
    id: p.id, name: p.name, provider: providerText(p), model: p.model, host: hostText(p.baseUrl),
    isDefault: p.id === def, missingKey: needsKey(p) && !p.hasKey,
  }));
}

export const addDisabledReason = (count: number): string | null => (count >= AI_LIMITS.max ? AI_PROFILE_MESSAGES.full : null);

/** A reply on one line; the row cuts it with an ellipsis. */
export const oneLine = (s: string): string => s.replace(/\s+/g, " ").trim();

export function visibleRoles(on: { chat: boolean; news: boolean }): (AiRoleDef & { id: AiRoleId })[] {
  return AI_ROLES.filter((r) => (r.id === "chat" ? on.chat : r.id.startsWith("news-") ? on.news : true));
}

/** "" is "Default profile", labelled with the profile it resolves to now. `selected` is "" for a removed profile too. */
export function roleChoice(
  role: AiRoleId, roles: AiRoleMap, defaultId: string | null, profiles: readonly AiProfileView[],
): { options: { value: string; label: string }[]; selected: string; label: string } {
  const def = defaultProfileId(defaultId, profiles.map((p) => p.id));
  const name = profiles.find((p) => p.id === def)?.name;
  const options = [
    { value: "", label: name ? `Default profile (${name})` : "Default profile" },
    ...profiles.map((p) => ({ value: p.id, label: p.name })),
  ];
  const selected = profiles.some((p) => p.id === roles[role]) ? (roles[role] as string) : "";
  return { options, selected, label: options.find((o) => o.value === selected)!.label };
}

/** The role map with one job's choice; "" drops the job's key. */
export function withRole(roles: AiRoleMap, role: AiRoleId, profileId: string): AiRoleMap {
  const next = { ...roles };
  if (profileId === "") delete next[role];
  else next[role] = profileId;
  return next;
}

export const hourLabel = (h: number): string => `${String(h).padStart(2, "0")}:00`;
export const HOUR_OPTIONS = Array.from({ length: 24 }, (_, h) => ({ value: h, label: hourLabel(h) }));

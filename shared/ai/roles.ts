// A role is one job the app gives a model. The owner assigns each role a profile (the `aiRoles` setting); a role
// with none uses the default profile (`aiDefaultProfile`), and with no default the first profile in the list.
import { isRecordId } from "../collections/base";
import { isObject } from "../collections/heal";

export interface AiRoleDef { id: string; name: string; description: string }

export const AI_ROLES = [
  { id: "chat", name: "Chat", description: "The Chat screen's assistant. Needs a model that can call tools to look things up." },
  { id: "news-triage", name: "News triage", description: "Scores new news items for relevance and importance. A small, fast model is enough." },
  { id: "news-report", name: "Daily news report", description: "Writes the daily report from the scored items." },
  { id: "news-research", name: "News research", description: "Reads a story's article and writes a sourced brief." },
  { id: "plugins", name: "Plugins", description: "What plugins use when they ask for a model without naming a profile." },
] as const satisfies readonly AiRoleDef[];

export type AiRoleId = (typeof AI_ROLES)[number]["id"];
export type AiRoleMap = Partial<Record<AiRoleId, string>>;   // role -> profile id

export const isAiRole = (x: unknown): x is AiRoleId => AI_ROLES.some((r) => r.id === x);

/** Known roles with a record-id value; anything else is dropped. */
export function healAiRoles(raw: unknown): AiRoleMap {
  const out: AiRoleMap = {};
  if (!isObject(raw)) return out;
  for (const r of AI_ROLES) if (isRecordId(raw[r.id])) out[r.id] = raw[r.id] as string;
  return out;
}

/**
 * The profile a role uses: the role's own when it still exists, else the default when it exists, else the first
 * profile; null with no profiles. `ids` is the profile list's ids in order.
 */
export function resolveProfileId(role: AiRoleId, roles: AiRoleMap, defaultId: string | null, ids: readonly string[]): string | null {
  const own = roles[role];
  if (own !== undefined && ids.includes(own)) return own;
  if (defaultId !== null && ids.includes(defaultId)) return defaultId;
  return ids[0] ?? null;
}

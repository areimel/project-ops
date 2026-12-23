import { isObject } from "./collections/heal";

export type FeatureStage = "stable" | "experimental";
export interface FeatureDef {
  id: string;
  name: string;
  description: string;
  stage: FeatureStage;
  default: boolean;
  dependsOn: readonly string[];   // ids that must be on too
  owner?: string;                 // experimental only: who answers for it
  removeBy?: string;              // experimental only: YYYY-MM-DD; a test fails after it
}

export type FeatureId = "tasks" | "resources" | "news" | "usage" | "ai" | "ai-chat" | "ai-news" | "community-plugins";
export type FeatureOverrides = Record<string, boolean>;

export const FEATURES: readonly FeatureDef[] = [
  { id: "tasks", name: "Tasks", description: "A kanban board of your tasks, with the task feed on the dashboard.", stage: "stable", default: true, dependsOn: [] },
  { id: "resources", name: "Resources", description: "Your links, services and news, on their own screen.", stage: "stable", default: true, dependsOn: [] },
  { id: "news", name: "News", description: "Status and release news from the sources you pick.", stage: "stable", default: true, dependsOn: ["resources"] },
  { id: "usage", name: "Usage meters", description: "Usage meters and renewals for the services you pay for.", stage: "stable", default: true, dependsOn: ["resources"] },
  { id: "ai", name: "AI", description: "Connect language models, local or hosted, for the features below and for plugins. Set up in Settings > AI.", stage: "stable", default: false, dependsOn: [] },
  { id: "ai-chat", name: "AI chat", description: "A Chat screen with an assistant that can look up your projects, tasks, news and services.", stage: "stable", default: false, dependsOn: ["ai"] },
  { id: "ai-news", name: "AI news agent", description: "Scores news for relevance and importance, researches a story and writes a daily report.", stage: "stable", default: false, dependsOn: ["ai", "news"] },
  {
    id: "community-plugins", name: "Community plugins",
    description: "Browse and install plugins from the community list. Its downloads have not run against the live site yet.",
    stage: "experimental", default: false, dependsOn: [], owner: "Alec Reimel", removeBy: "2027-06-30",
  },
];

const byId = new Map(FEATURES.map((f) => [f.id, f]));

function valueOf(def: FeatureDef, overrides: FeatureOverrides): boolean {
  const v = Object.prototype.hasOwnProperty.call(overrides, def.id) ? overrides[def.id] : undefined;
  return typeof v === "boolean" ? v : def.default;
}

function on(def: FeatureDef, overrides: FeatureOverrides, seen: ReadonlySet<string>): boolean {
  if (seen.has(def.id)) return false;
  if (!valueOf(def, overrides)) return false;
  const next = new Set(seen).add(def.id);
  return def.dependsOn.every((d) => {
    const dep = byId.get(d);
    return dep !== undefined && on(dep, overrides, next);
  });
}

/** The one decision point: the override or the default, and every dependency on too. */
export function isFeatureOn(id: FeatureId, overrides: FeatureOverrides): boolean {
  const def = byId.get(id);
  return def !== undefined && on(def, overrides, new Set());
}

/** Known ids with boolean values only. */
export function healFeatures(raw: unknown): FeatureOverrides {
  const out: FeatureOverrides = {};
  if (!isObject(raw)) return out;
  for (const f of FEATURES) {
    const v = Object.prototype.hasOwnProperty.call(raw, f.id) ? raw[f.id] : undefined;
    if (typeof v === "boolean") out[f.id] = v;
  }
  return out;
}

export function featureRows(overrides: FeatureOverrides): { def: FeatureDef; on: boolean; value: boolean; blockedBy: string | null }[] {
  return FEATURES.map((def) => {
    const blocker = def.dependsOn.map((d) => byId.get(d)).find((d) => d === undefined || !on(d, overrides, new Set()));
    return {
      def,
      on: on(def, overrides, new Set()),
      value: valueOf(def, overrides),
      blockedBy: blocker ? blocker.name : null,
    };
  });
}

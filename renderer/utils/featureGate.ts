import { FEATURES, isFeatureOn, type FeatureId, type FeatureOverrides } from "../../shared/features";

export interface FeatureFlags { tasks: boolean; resources: boolean; news: boolean; usage: boolean }

export function featureFlags(o: FeatureOverrides): FeatureFlags {
  return {
    tasks: isFeatureOn("tasks", o),
    resources: isFeatureOn("resources", o),
    news: isFeatureOn("news", o),
    usage: isFeatureOn("usage", o),
  };
}

/** A new overrides object; the key is dropped when `on` equals the feature's default. */
export function withFeature(o: FeatureOverrides, id: FeatureId, on: boolean): FeatureOverrides {
  const next: FeatureOverrides = { ...o };
  if (FEATURES.find((f) => f.id === id)?.default === on) delete next[id];
  else next[id] = on;
  return next;
}

const NONE: readonly never[] = [];

/** Each part whose feature is off becomes an empty list; parts that are on keep their identity. */
export function gateSources<T, S, N>(
  src: { tasks: readonly T[]; services: readonly S[]; news: readonly N[] }, f: FeatureFlags,
): { tasks: readonly T[]; services: readonly S[]; news: readonly N[] } {
  return {
    tasks: f.tasks ? src.tasks : NONE,
    services: f.usage ? src.services : NONE,
    news: f.news ? src.news : NONE,
  };
}

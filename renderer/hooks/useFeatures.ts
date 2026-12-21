import { useCallback, useMemo } from "react";
import { isFeatureOn, type FeatureId, type FeatureOverrides } from "../../shared/features";
import { featureFlags, withFeature, type FeatureFlags } from "../utils/featureGate";
import { useSetting } from "./useSettings";

export type { FeatureFlags };

export function useFeature(id: FeatureId): boolean {
  const [overrides] = useSetting("features");
  return isFeatureOn(id, overrides);
}

export function useFeatureOverrides(): [FeatureOverrides, (id: FeatureId, on: boolean) => void] {
  const [overrides, setOverrides] = useSetting("features");
  const set = useCallback((id: FeatureId, on: boolean) => setOverrides(withFeature(overrides, id, on)), [overrides, setOverrides]);
  return [overrides, set];
}

/** One object for components that gate several parts. */
export function useFeatureFlags(): FeatureFlags {
  const [overrides] = useSetting("features");
  return useMemo(() => featureFlags(overrides), [overrides]);
}

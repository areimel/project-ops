import { useMemo } from "react";
import { useAttention } from "../apps/dashboard/useAttention";
import { useFeatureFlags } from "../hooks/useFeatures";
import { gateSources } from "../utils/featureGate";
import { useNow } from "../hooks/useNow";
import { useNewsFeed } from "../hooks/useNews";
import { useProjects } from "../hooks/useProjects";
import { useServices } from "../hooks/useServices";
import { navBadges, type NavBadge } from "./navBadges";

/** The count on each sidebar link, from the same models the screens use. */
export function useNavBadges(): Record<string, NavBadge | null> {
  const { projects } = useProjects();
  const { services } = useServices();
  const { feed } = useNewsFeed();
  const f = useFeatureFlags();
  const now = useNow([projects]);
  const { attention, taskStats } = useAttention(now);
  const src = gateSources({ tasks: [], services, news: feed.items }, f);
  return useMemo(
    () => navBadges({ attention, projects, tasks: taskStats, services: src.services, news: src.news }),
    [attention, projects, taskStats, src.services, src.news],
  );
}

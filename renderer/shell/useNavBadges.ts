import { useMemo } from "react";
import { useAttention } from "../apps/dashboard/useAttention";
import { useNow } from "../hooks/useNow";
import { useProjects } from "../hooks/useProjects";
import { useServices } from "../hooks/useServices";
import { navBadges, type NavBadge } from "./navBadges";

/** The count on each sidebar link, from the same models the screens use. */
export function useNavBadges(): Record<string, NavBadge | null> {
  const { projects } = useProjects();
  const { services } = useServices();
  const now = useNow([projects]);
  const { attention, taskStats } = useAttention(now);
  return useMemo(
    () => navBadges({ attention, projects, tasks: taskStats, services }),
    [attention, projects, taskStats, services],
  );
}

import { useMemo } from "react";
import { localDayKey } from "../../../shared/projects/record";
import { useProjects } from "../../hooks/useProjects";
import { useServices } from "../../hooks/useServices";
import { useTasks } from "../../hooks/useTasks";
import { tasksIntel } from "../tasks/tasksModel";
import { useNewsFeed } from "../../hooks/useNews";
import { newsAttention } from "../resources/news/newsModel";
import { attentionItems, taskAttention, usageAttention, withNewsAttention, withTaskAttention, type AttentionItem } from "./intelModel";

/** What needs attention (projects, overdue tasks, service limits, open incidents) and the task counts behind it, at time `now`. */
export function useAttention(now: number): { attention: AttentionItem[]; taskStats: ReturnType<typeof tasksIntel> } {
  const { projects } = useProjects();
  const { tasks } = useTasks();
  const { services } = useServices();
  const { feed } = useNewsFeed();
  const taskStats = useMemo(() => tasksIntel(tasks, localDayKey(now)), [tasks, now]);
  const attention = useMemo(() => [
    ...withNewsAttention(withTaskAttention(attentionItems(projects, now), taskAttention(taskStats)), newsAttention(feed.items)),
    ...usageAttention(services, now),
  ], [projects, now, taskStats, services, feed.items]);
  return { attention, taskStats };
}

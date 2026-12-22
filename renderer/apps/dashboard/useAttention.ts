import { useMemo } from "react";
import { localDayKey } from "../../../shared/projects/record";
import { useProjects } from "../../hooks/useProjects";
import { useServices } from "../../hooks/useServices";
import { useTasks } from "../../hooks/useTasks";
import { useNewsAssessments, useNewsReport } from "../../hooks/useAiNews";
import { aiNewsAttention } from "../resources/news/aiNewsModel";
import { tasksIntel } from "../tasks/tasksModel";
import { useFeature, useFeatureFlags } from "../../hooks/useFeatures";
import { gateSources } from "../../utils/featureGate";
import { useNewsFeed } from "../../hooks/useNews";
import { useSetting } from "../../hooks/useSettings";
import { useUpdate } from "../../hooks/useUpdate";
import { newsAttention } from "../resources/news/newsModel";
import { attentionItems, taskAttention, updateAttention, usageAttention, withNewsAttention, withTaskAttention, type AttentionItem } from "./intelModel";

/** What needs attention (projects, overdue tasks, service limits, open incidents, the app's own update) and the task counts behind it, at time `now`. */
export function useAttention(now: number): { attention: AttentionItem[]; taskStats: ReturnType<typeof tasksIntel> } {
  const { projects } = useProjects();
  const { tasks } = useTasks();
  const { services } = useServices();
  const { feed } = useNewsFeed();
  const { state: update } = useUpdate();
  const [skipped] = useSetting("updateSkippedVersion");
  const f = useFeatureFlags();
  const ai = useFeature("ai-news");
  const scores = useNewsAssessments(ai);
  const { report } = useNewsReport(ai);
  const src = gateSources({ tasks, services, news: feed.items }, f);
  const taskStats = useMemo(() => tasksIntel(src.tasks, localDayKey(now)), [src.tasks, now]);
  // The update row goes after every danger row (missing folders, overdue tasks, open incidents), before the lesser ones;
  // the news agent's alerts go ahead of it.
  const attention = useMemo(() => [
    ...withNewsAttention(
      withTaskAttention(
        withNewsAttention(withTaskAttention(attentionItems(projects, now), taskAttention(taskStats)), newsAttention(src.news)),
        updateAttention(update, skipped),
      ),
      aiNewsAttention(src.news, scores, report, now),
    ),
    ...usageAttention(src.services, now),
  ], [projects, now, taskStats, src.services, src.news, scores, report, update, skipped]);
  return { attention, taskStats };
}

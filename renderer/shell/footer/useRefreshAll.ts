import { useCallback } from "react";
import { lastScanAt } from "../../apps/dashboard/intelModel";
import { useAttempt } from "../../hooks/useAttempt";
import { useNewsFeed, useNewsRefreshState } from "../../hooks/useNews";
import { useProjects } from "../../hooks/useProjects";
import { useRoots, useScanState } from "../../hooks/useProjectRoots";
import { useServices, useUsageRefreshState } from "../../hooks/useServices";
import { scanMessage } from "../../utils/projectText";
import { canRescan, type RefreshTimes } from "./footerModel";

/**
 * The footer's global refresh: a rescan (when there is a scan folder), every live usage service and every enabled
 * news source, started together through their own channels. Each part keeps its own guards and refresh state.
 */
export function useRefreshAll(): { running: boolean; times: RefreshTimes; refresh(): void } {
  const projects = useProjects();
  const { roots } = useRoots();
  const scanning = useScanState();
  const usage = useUsageRefreshState();
  const news = useNewsRefreshState();
  const { refresh: refreshUsage } = useServices();
  const { refresh: refreshNews } = useNewsFeed();
  const attempt = useAttempt();
  const rescan = canRescan(scanning, roots.length);
  const running = scanning || usage.running || news.running;

  const refresh = useCallback(() => {
    if (rescan) void attempt(projects.scan, scanMessage);
    void attempt(() => refreshUsage(null));
    void attempt(() => refreshNews(null));
  }, [rescan, attempt, projects.scan, refreshUsage, refreshNews]);

  return { running, times: { projects: lastScanAt(projects.projects), usage: usage.lastRunAt, news: news.lastRunAt }, refresh };
}

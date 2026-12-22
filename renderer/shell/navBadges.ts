// The badge on each app's title-bar button: one count and its tone, or none. Pure: no React, no DOM, no clock.
// Each count comes from the model that already computes it (the dashboard's attention rows, the projects' missing
// flag, the tasks' intel, the services' meter levels), so the badge never disagrees with the screen it opens.
import type { StatusTone } from "../components/common/StatusDot";
import type { AttentionItem } from "../apps/dashboard/intelModel";
import { TASKS_APP_ID } from "../apps/tasks/tasksModel";
import type { tasksIntel } from "../apps/tasks/tasksModel";
import { RESOURCES_APP_ID, serviceLevel } from "../apps/resources/resourcesModel";
import type { ProjectView } from "../../shared/projects/view";
import type { ServiceView } from "../../shared/usage/services";
import type { NewsItemView } from "../../shared/news/items";
import { openIncidentCount } from "../apps/resources/news/newsModel";
import { plural } from "../utils/plural";

export interface NavBadge { count: number; tone: StatusTone; title: string }

export const DASHBOARD_APP_ID = "dashboard";
export const PROJECTS_APP_ID = "projects";

export interface NavBadgeInput {
  attention: readonly AttentionItem[];
  projects: readonly ProjectView[];
  tasks: ReturnType<typeof tasksIntel>;
  services: readonly ServiceView[];
  news: readonly NewsItemView[];
  /** How many alert items count (`alertItems` in aiNewsModel.ts, as the dashboard rows do). */
  alerts?: number;
}

const alertTitle = (n: number): string => (n > 0 ? plural(n, "news alert", "news alerts") : "");

/** One badge per app id; null when the app has nothing to show. */
export function navBadges(input: NavBadgeInput): Record<string, NavBadge | null> {
  const { attention, projects, tasks, services, news, alerts = 0 } = input;

  const missing = projects.filter((p) => p.missing).length;
  const over = services.filter((s) => serviceLevel(s) === "over").length;
  const incidents = openIncidentCount(news);
  const near = services.filter((s) => serviceLevel(s) === "warn").length;

  return {
    [DASHBOARD_APP_ID]: attention.length > 0
      ? {
        count: attention.length,
        tone: attention[0].tone,
        title: attention.length === 1 ? "1 needs attention" : `${attention.length} need attention`,
      }
      : null,
    [PROJECTS_APP_ID]: missing > 0
      ? { count: missing, tone: "danger", title: plural(missing, "missing folder", "missing folders") }
      : null,
    [TASKS_APP_ID]: tasks.overdue > 0
      ? { count: tasks.overdue, tone: "danger", title: `${tasks.overdue} overdue` }
      : tasks.open > 0
        ? { count: tasks.open, tone: "muted", title: `${tasks.open} open` }
        : null,
    [RESOURCES_APP_ID]: over + incidents > 0
      ? {
        count: over + incidents + alerts, tone: "danger",
        title: [over > 0 ? `${over} over limit` : "", incidents > 0 ? plural(incidents, "incident", "incidents") : "", alertTitle(alerts)].filter(Boolean).join(", "),
      }
      : near + alerts > 0
        ? { count: near + alerts, tone: "accent", title: [alertTitle(alerts), near > 0 ? `${near} near limit` : ""].filter(Boolean).join(", ") }
        : null,
  };
}

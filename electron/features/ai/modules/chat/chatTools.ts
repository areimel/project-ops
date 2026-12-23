// The chat's lookup tools: all read-only, and offered only while their feature is on. Each reads the views the page
// gets and hands them to a pure mapper in toolData.ts.
import { tool, type ToolSet } from "ai";
import * as z from "zod";
import { localDayKey } from "../../../../../shared/projects/record";
import { isFeatureOn } from "../../../../../shared/features";
import { NEWS_ITEM_KINDS } from "../../../../../shared/news/sources";
import { PROJECT_STATUSES } from "../../../../../shared/projects/record";
import { TASK_STATUSES } from "../../../../../shared/tasks/tasks";
import { listAssessments } from "../../../../store/newsAgentStore";
import { getSettings } from "../../../../store/settings";
import { feed } from "../../../news/newsFeed";
import { listViews as projectViews } from "../../../projects";
import { listViews as taskViews } from "../../../tasks";
import { listViews as serviceViews } from "../../../usage";
import {
  getProject, listNews, listProjects, listServices, listTasks, overview, toolNames, type ToolFlags,
} from "./toolData";

function flags(): ToolFlags {
  const { features } = getSettings();
  return { tasks: isFeatureOn("tasks", features), news: isFeatureOn("news", features), usage: isFeatureOn("usage", features) };
}

const text = z.string().optional();
const limit = z.number().optional();

export function chatTools(): ToolSet {
  const on = flags();
  const tasks = () => (on.tasks ? taskViews() : null);
  const all: ToolSet = {
    list_projects: tool({
      description: "List the owner's projects with status, stack, git state and open task count.",
      inputSchema: z.object({ query: text, status: z.enum(PROJECT_STATUSES).optional(), category: text, stack: text, limit }),
      execute: async (q) => listProjects(projectViews(), tasks(), q),
    }),
    get_project: tool({
      description: "Everything about one project: description, site details, links, recent commits, open tasks. Give its id, serial or name.",
      inputSchema: z.object({ project: z.string() }),
      execute: async ({ project }) => getProject(projectViews(), tasks(), project, Date.now()),
    }),
    list_tasks: tool({
      description: "List tasks (open ones unless a status is given), soonest due first. dueBefore is YYYY-MM-DD.",
      inputSchema: z.object({
        status: z.enum(TASK_STATUSES).optional(), projectId: text, dueBefore: text, overdueOnly: z.boolean().optional(), query: text, limit,
      }),
      execute: async (q) => listTasks(taskViews(), projectViews(), q, localDayKey(Date.now())),
    }),
    list_news: tool({
      description: "Status and release news from the owner's sources, open incidents first.",
      inputSchema: z.object({
        kind: z.enum(NEWS_ITEM_KINDS).optional(), openOnly: z.boolean().optional(), sinceDays: z.number().optional(), query: text, limit,
      }),
      execute: async (q) => listNews(feed().items, listAssessments(), q, Date.now()),
    }),
    list_services: tool({
      description: "The owner's paid services with plan, renewal date and usage meters.",
      inputSchema: z.object({}),
      execute: async () => listServices(serviceViews()),
    }),
    app_overview: tool({
      description: "Counts and what needs attention: missing and uncommitted projects, overdue tasks, open incidents, meters near their limit.",
      inputSchema: z.object({}),
      execute: async () => overview({
        projects: projectViews(), tasks: tasks(),
        news: on.news ? feed().items : null, services: on.usage ? serviceViews() : null,
      }, localDayKey(Date.now())),
    }),
  };
  return Object.fromEntries(toolNames(on).map((name) => [name, all[name]]));
}

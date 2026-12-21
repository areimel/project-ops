import { lazy } from "react";
import type { AppDefinition } from "../types";
import { TASKS_APP_ID } from "./tasksModel";

export const tasks: AppDefinition = {
  id: TASKS_APP_ID,
  name: "Tasks",
  icon: "kanban",
  summary: "A kanban board for the work on your projects.",
  feature: "tasks",
  component: lazy(() => import("./TasksApp")),
  commands: [
    { id: "tasks.new", label: "New task", group: "Tasks", keys: ["n"] },
    { id: "tasks.search", label: "Search tasks", group: "Tasks", keys: ["/"] },
    { id: "tasks.clear-filters", label: "Clear filters", group: "Tasks" },
  ],
};

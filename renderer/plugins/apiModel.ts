// What a plugin may read: exactly the fields plugin-api/index.d.ts declares, in fresh objects and arrays.
import type { PluginProject, PluginTask } from "../../plugin-api/index";
import type { ProjectView } from "../../shared/projects/view";
import type { TaskView } from "../../shared/tasks/tasks";

export const PLUGIN_PROJECT_KEYS = [
  "id", "name", "description", "category", "tags", "status", "pinned", "missing", "serial", "folder", "branch",
  "lastCommitAt", "dirty", "stack", "createdAt", "updatedAt",
] as const satisfies readonly (keyof PluginProject)[];

export const PLUGIN_TASK_KEYS = [
  "id", "title", "notes", "status", "priority", "due", "tags", "projectId", "createdAt", "updatedAt",
] as const satisfies readonly (keyof PluginTask)[];

export function toPluginProject(v: ProjectView): PluginProject {
  return {
    id: v.id, name: v.name, description: v.description, category: v.category, tags: [...v.tags], status: v.status,
    pinned: v.pinned, missing: v.missing, serial: v.serial, folder: v.folder, branch: v.branch,
    lastCommitAt: v.lastCommitAt, dirty: v.dirty, stack: [...v.stack], createdAt: v.createdAt, updatedAt: v.updatedAt,
  };
}

export function toPluginTask(v: TaskView): PluginTask {
  return {
    id: v.id, title: v.title, notes: v.notes, status: v.status, priority: v.priority, due: v.due,
    tags: [...v.tags], projectId: v.projectId, createdAt: v.createdAt, updatedAt: v.updatedAt,
  };
}

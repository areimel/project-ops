import type { TaskPatch } from "../../shared/tasks/tasks";
import { TASK_STATUSES } from "../../shared/tasks/tasks";
import { clearDone, create, listViews, move, remove, restore, update } from "../features/tasks";
import { handle, type Check } from "./handle";
import { v } from "./validate";

// The patch is the one raw argument and goes straight into healTaskPatch (features/tasks.ts).
// Everything else addresses a task by record id, with a status from the fixed list.
const patch = v.raw as Check<TaskPatch>;

export function register(): void {
  handle("tasks:list", v.none, () => listViews());
  handle("tasks:create", v.args(patch), (raw) => create(raw));
  handle("tasks:update", v.args(v.recordId, patch), (id, raw) => update(id, raw));
  handle("tasks:move", v.args(v.recordId, v.oneOf(TASK_STATUSES), v.nullable(v.recordId)), (id, status, beforeId) => move(id, status, beforeId));
  handle("tasks:remove", v.args(v.recordId), (id) => remove(id));
  handle("tasks:restore", v.args(v.recordId), (id) => restore(id));
  handle("tasks:clear-done", v.none, () => clearDone());
}

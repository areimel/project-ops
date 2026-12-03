import type { TaskPatch, TaskStatus, TaskView } from "../tasks/tasks";
import { event, invoke } from "./define";

// The owner's tasks. Text arrives only inside a patch, which main heals before storing.
export const tasksIpc = {
  "tasks:list": invoke<[], TaskView[]>(),                                                    // flat, stored order
  "tasks:create": invoke<[patch: TaskPatch], TaskView>(),                                    // needs a title; end of its column
  "tasks:update": invoke<[id: string, patch: TaskPatch], TaskView>(),                       // a status change goes to the end of the new column
  "tasks:move": invoke<[id: string, status: TaskStatus, beforeId: string | null], TaskView>(),
  "tasks:remove": invoke<[id: string], void>(),
  "tasks:restore": invoke<[id: string], TaskView>(),                                         // only the last removed task
  "tasks:clear-done": invoke<[], number>(),                                                  // how many were removed
  "tasks:changed": event<TaskView[]>(),                                                      // after every write
} as const;

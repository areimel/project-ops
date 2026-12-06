// The tasks feature: what electron/ipc/tasks.ts calls. Patches from the page are untrusted and healed here.
import {
  TASK_LIMITS, TASK_MESSAGES, healTaskPatch, taskPatchProblem, toTaskView, type TaskRecord, type TaskStatus, type TaskView,
} from "../../shared/tasks/tasks";
import { emit } from "../ipc/handle";
import { tasksStore } from "../store/tasks";
import { editTask, moveTask, withoutDone } from "./tasksCore";

export const listViews = (): TaskView[] => tasksStore().list().map(toTaskView);

let initialised = false;
let lastRemoved: { record: TaskRecord; index: number } | null = null;

/** Subscribes the page push to the store, once. Call after app ready. */
export function initTasks(): void {
  if (initialised) return;
  initialised = true;
  tasksStore().onChange((items) => emit("tasks:changed", items.map(toTaskView)));
}

function check(raw: unknown, requireAll: boolean): void {
  const problem = taskPatchProblem(raw, requireAll);
  if (problem) throw new Error(problem);
}

function viewOf(id: string): TaskView {
  const record = tasksStore().get(id);
  if (!record) throw new Error("Not found");
  return toTaskView(record);
}

export function create(raw: unknown): TaskView {
  const store = tasksStore();
  if (store.list().length >= TASK_LIMITS.max) throw new Error(TASK_MESSAGES.full);
  check(raw, true);
  return toTaskView(store.create(healTaskPatch(raw)));
}

export function update(id: string, raw: unknown): TaskView {
  check(raw, false);
  const store = tasksStore();
  store.replaceAll(editTask(store.list(), id, healTaskPatch(raw), Date.now()));
  return viewOf(id);
}

export function move(id: string, status: TaskStatus, beforeId: string | null): TaskView {
  const store = tasksStore();
  const next = moveTask(store.list(), id, status, beforeId, Date.now());
  if (next) store.replaceAll(next);
  return viewOf(id);
}

export function remove(id: string): void {
  lastRemoved = tasksStore().remove(id);
}

export function restore(id: string): TaskView {
  const store = tasksStore();
  if (store.list().length >= TASK_LIMITS.max) throw new Error(TASK_MESSAGES.full);
  if (!lastRemoved || lastRemoved.record.id !== id) throw new Error(TASK_MESSAGES.gone);
  const record = store.restore(lastRemoved.record, lastRemoved.index);
  lastRemoved = null;
  return toTaskView(record);
}

/** Removes every done task and returns how many. */
export function clearDone(): number {
  const store = tasksStore();
  const all = store.list();
  const keep = withoutDone(all);
  if (keep.length !== all.length) store.replaceAll(keep);   // one write and one push
  lastRemoved = null;
  return all.length - keep.length;
}

/** Drops the held "last removed" task (import and reset). */
export function forgetRemovedTask(): void {
  lastRemoved = null;
}

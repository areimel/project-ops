// The task dialog's form state and the patch it sends. Normalising matches healTaskPatch, so a field counts as
// changed only when the stored value would really differ.
import { isoDate, line, strList, text } from "../../../shared/collections/heal";
import { TASK_LIMITS, TASK_MESSAGES, type TaskPatch, type TaskPriority, type TaskStatus, type TaskView } from "../../../shared/tasks/tasks";

/** The form's state. due "" = no date; projectId "" = no project. */
export interface TaskDraft {
  title: string; notes: string; status: TaskStatus; priority: TaskPriority;
  due: string; tags: string[]; projectId: string;
}
export interface TaskDefaults { status?: TaskStatus; projectId?: string | null }

export function draftOf(task: TaskView): TaskDraft {
  return {
    title: task.title, notes: task.notes, status: task.status, priority: task.priority,
    due: task.due ?? "", tags: task.tags.slice(), projectId: task.projectId ?? "",
  };
}

/** Status "todo", priority "normal", everything else empty, then the defaults. */
export function newDraft(defaults: TaskDefaults = {}): TaskDraft {
  return {
    title: "", notes: "", status: defaults.status ?? "todo", priority: "normal",
    due: "", tags: [], projectId: defaults.projectId ?? "",
  };
}

/** Field errors for the form's `error` props; null when it can be saved. Same words as TASK_MESSAGES. */
export function draftProblem(d: TaskDraft): { title?: string; due?: string } | null {
  const out: { title?: string; due?: string } = {};
  if (line(d.title, TASK_LIMITS.title) === "") out.title = TASK_MESSAGES.title;
  const due = d.due.trim();
  if (due !== "" && isoDate(due) === null) out.due = TASK_MESSAGES.due;
  return out.title || out.due ? out : null;
}

const same = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((x, i) => x === b[i]);

/**
 * With `original` null (a new task): every field, normalised as healTaskPatch does. With an original: only the
 * fields that differ after normalising (line, text, strList, trimmed date, "" -> null); null when nothing changed.
 * Never call it while draftProblem is not null.
 */
export function draftPatch(original: TaskView | null, d: TaskDraft): TaskPatch | null {
  const next = {
    title: line(d.title, TASK_LIMITS.title),
    notes: text(d.notes, TASK_LIMITS.notes),
    status: d.status,
    priority: d.priority,
    due: isoDate(d.due.trim()),
    tags: strList(d.tags, TASK_LIMITS.tags, TASK_LIMITS.tag),
    projectId: d.projectId === "" ? null : d.projectId,
  };
  if (original === null) return next;
  const patch: TaskPatch = {};
  if (next.title !== original.title) patch.title = next.title;
  if (next.notes !== original.notes) patch.notes = next.notes;
  if (next.status !== original.status) patch.status = next.status;
  if (next.priority !== original.priority) patch.priority = next.priority;
  if (next.due !== original.due) patch.due = next.due;
  if (!same(next.tags, original.tags)) patch.tags = next.tags;
  if (next.projectId !== original.projectId) patch.projectId = next.projectId;
  return Object.keys(patch).length > 0 ? patch : null;
}

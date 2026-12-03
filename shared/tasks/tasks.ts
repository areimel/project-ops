// The owner's tasks (tasks.json), shown on the kanban board. Main-only collection;
// the page edits one through a healed TaskPatch.
import type { CollectionSpec, RecordBase } from "../collections/base";
import { isRecordId } from "../collections/base";
import { isObject, isoDate, line, oneOf, strList, text } from "../collections/heal";
import { PROJECT_LIMITS } from "../projects/record";

export const TASK_LIMITS = {
  max: 1000, title: 200, notes: 4000,
  tags: PROJECT_LIMITS.tags, tag: PROJECT_LIMITS.tag,        // 20 tags, 32 characters each
} as const;

export const TASK_STATUSES = ["backlog", "todo", "doing", "done"] as const;   // also the column order
export type TaskStatus = (typeof TASK_STATUSES)[number];
export const TASK_PRIORITIES = ["low", "normal", "high"] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];

/** Display labels live here so main, the board and the announcements say the same words. */
export const STATUS_LABELS: Record<TaskStatus, string> = { backlog: "Backlog", todo: "To do", doing: "In progress", done: "Done" };
export const PRIORITY_LABELS: Record<TaskPriority, string> = { low: "Low", normal: "Normal", high: "High" };

export interface TaskFields {
  title: string;              // line(), never empty, at most 200
  notes: string;              // text(), line breaks kept, at most 4000, "" = none
  status: TaskStatus;         // unknown -> "todo"
  priority: TaskPriority;     // unknown -> "normal"
  due: string | null;         // isoDate() YYYY-MM-DD (a local calendar day), else null
  tags: string[];             // strList(tags, 20, 32)
  projectId: string | null;   // isRecordId() shape check only; never checked against projects.json
}

export type TaskRecord = RecordBase & TaskFields;
export interface TaskView extends TaskFields { id: string; createdAt: number; updatedAt: number }

/** What the page may send for a new task or an edit: only the keys it wants to set. */
export type TaskPatch = Partial<TaskFields>;

const tagList = (x: unknown): string[] => strList(x, TASK_LIMITS.tags, TASK_LIMITS.tag);

/** A stored record's fields; null when the title is empty. Every other field heals to a default. */
export function healTask(raw: unknown): TaskFields | null {
  if (!isObject(raw)) return null;
  const title = line(raw.title, TASK_LIMITS.title);
  if (title === "") return null;
  return {
    title,
    notes: text(raw.notes, TASK_LIMITS.notes),
    status: oneOf(raw.status, TASK_STATUSES, "todo"),
    priority: oneOf(raw.priority, TASK_PRIORITIES, "normal"),
    due: isoDate(raw.due),
    tags: tagList(raw.tags),
    projectId: isRecordId(raw.projectId) ? raw.projectId : null,
  };
}

const isStatus = (x: unknown): x is TaskStatus => typeof x === "string" && (TASK_STATUSES as readonly string[]).includes(x);
const isPriority = (x: unknown): x is TaskPriority => typeof x === "string" && (TASK_PRIORITIES as readonly string[]).includes(x);

/**
 * Keeps only the six user keys with valid values; an invalid value drops that key, never defaults it.
 * title: kept when non-empty after line(). notes: any string, through text() ("" clears).
 * status, priority: kept when one of the values. due: null or "" -> null; a real date -> it; else dropped.
 * tags: an array -> strList(). projectId: null or "" -> null; a record id -> it; else dropped.
 */
export function healTaskPatch(raw: unknown): TaskPatch {
  const out: TaskPatch = {};
  if (!isObject(raw)) return out;
  const title = line(raw.title, TASK_LIMITS.title);
  if (title !== "") out.title = title;
  if (typeof raw.notes === "string") out.notes = text(raw.notes, TASK_LIMITS.notes);
  if (isStatus(raw.status)) out.status = raw.status;
  if (isPriority(raw.priority)) out.priority = raw.priority;
  if (raw.due === null || raw.due === "") out.due = null;
  else { const d = isoDate(raw.due); if (d !== null) out.due = d; }
  if (Array.isArray(raw.tags)) out.tags = tagList(raw.tags);
  if (raw.projectId === null || raw.projectId === "") out.projectId = null;
  else if (isRecordId(raw.projectId)) out.projectId = raw.projectId;
  return out;
}

export const TASK_MESSAGES = {
  title: "Give the task a title.",
  due: "Use a full date.",
  full: `You can keep at most ${TASK_LIMITS.max} tasks.`,
  gone: "That task can no longer be brought back.",
} as const;

/**
 * Why a raw patch cannot be saved, in the owner's words, or null. A `title` that was sent but did not survive
 * healing is TASK_MESSAGES.title, and so is a missing title with `requireAll` (a new task). A `due` that was sent,
 * is not null or "", and did not survive healing is TASK_MESSAGES.due. Title is checked first.
 */
export function taskPatchProblem(raw: unknown, requireAll: boolean): string | null {
  const sent = isObject(raw) ? raw : {};
  const patch = healTaskPatch(raw);
  if (patch.title === undefined && (requireAll || Object.hasOwn(sent, "title"))) return TASK_MESSAGES.title;
  if (Object.hasOwn(sent, "due") && sent.due !== null && sent.due !== "" && patch.due === undefined) return TASK_MESSAGES.due;
  return null;
}

/** Only main opens it (openCollection(taskSpec)). */
export const taskSpec: CollectionSpec<TaskFields> = { name: "tasks", version: 1, max: TASK_LIMITS.max, heal: healTask };

/** Copies every field (tags as a new array). */
export function toTaskView(record: TaskRecord): TaskView {
  return {
    id: record.id, createdAt: record.createdAt, updatedAt: record.updatedAt,
    title: record.title, notes: record.notes, status: record.status, priority: record.priority,
    due: record.due, tags: record.tags.slice(), projectId: record.projectId,
  };
}

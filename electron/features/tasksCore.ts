// Pure task list edits: what features/tasks.ts writes back with replaceAll. replaceAll keeps each item's
// updatedAt as given, so these functions set it themselves.
import { placeTask } from "../../shared/tasks/order";
import { healTask, type TaskPatch, type TaskRecord, type TaskStatus } from "../../shared/tasks/tasks";

const notFound = (): Error => new Error("Not found");

/**
 * placeTask on records. `updatedAt` becomes `now` only when the status changes; a reorder in the same column is
 * not an edit and keeps it. Returns null when nothing would change (same status, same flat index), so the caller
 * skips the write. Throws Error("Not found") for an unknown id.
 */
export function moveTask(
  items: readonly TaskRecord[], id: string, status: TaskStatus, beforeId: string | null, now: number,
): TaskRecord[] | null {
  const current = items.find((t) => t.id === id);
  if (!current) throw notFound();
  const placed = placeTask(items, id, status, beforeId);
  if (current.status === status && placed.every((t, i) => t.id === items[i].id)) return null;
  return current.status === status ? placed : placed.map((t) => (t.id === id ? { ...t, updatedAt: now } : t));
}

/**
 * An edit as one new array: `{ ...current, ...patch }` healed with healTask (throws Error("Not found") for an unknown
 * id, Error("Invalid tasks record") if the result does not heal), `updatedAt = now` always (as the collection's
 * update does). When the patch changes the status, the task moves to the end of the new column (placeTask with null);
 * otherwise it keeps its index.
 */
export function editTask(items: readonly TaskRecord[], id: string, patch: TaskPatch, now: number): TaskRecord[] {
  const current = items.find((t) => t.id === id);
  if (!current) throw notFound();
  const { id: _id, createdAt, updatedAt: _updatedAt, ...fields } = current;
  const healed = healTask({ ...fields, ...patch });
  if (!healed) throw new Error("Invalid tasks record");
  const next: TaskRecord = { ...healed, id, createdAt, updatedAt: now };
  const replaced = items.map((t) => (t.id === id ? next : t));
  return healed.status === current.status ? replaced : placeTask(replaced, id, healed.status, null);
}

/** Every task that is not done, order kept. */
export function withoutDone(items: readonly TaskRecord[]): TaskRecord[] {
  return items.filter((t) => t.status !== "done");
}

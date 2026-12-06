// Task order is the array order of the collection; a column is the flat array filtered by status.
import type { TaskStatus } from "./tasks";

/**
 * A new array with task `id` set to `status` and placed before `beforeId` in that column. Generic, so it works on
 * records (main) and views (page); the moved item is `{ ...item, status }`, every other item is the same object.
 * Never touches timestamps. An unknown `id` returns a plain copy; `beforeId === id` keeps the item's index;
 * a `beforeId` that is not another task of `status` means the end of the column.
 */
export function placeTask<T extends { id: string; status: TaskStatus }>(
  items: readonly T[], id: string, status: TaskStatus, beforeId: string | null,
): T[] {
  const from = items.findIndex((t) => t.id === id);
  if (from < 0) return items.slice();
  const moved = { ...items[from], status };
  if (beforeId === id) {
    const same = items.slice();
    same[from] = moved;
    return same;
  }
  const rest = items.filter((t) => t.id !== id);
  const anchor = beforeId === null ? -1 : rest.findIndex((t) => t.id === beforeId && t.status === status);
  let at = anchor;
  if (at < 0) {
    let last = -1;
    rest.forEach((t, i) => { if (t.status === status) last = i; });
    at = last < 0 ? rest.length : last + 1;
  }
  rest.splice(at, 0, moved);
  return rest;
}

/** The ids of one column in order. */
export function columnIds<T extends { id: string; status: TaskStatus }>(items: readonly T[], status: TaskStatus): string[] {
  return items.filter((t) => t.status === status).map((t) => t.id);
}

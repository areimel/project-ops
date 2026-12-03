// Drag-time arrangement of the board as ids per column, and how a drop becomes one place(id, status, beforeId).
// No dnd-kit import: the hook feeds these functions its ids.
import { TASK_STATUSES, type TaskStatus } from "../../../shared/tasks/tasks";

export type BoardOrder = Record<TaskStatus, string[]>;

/** The ids of each (filtered, capped) column as rendered. */
export function orderOf(columns: Record<TaskStatus, readonly { id: string }[]>): BoardOrder {
  return {
    backlog: columns.backlog.map((t) => t.id), todo: columns.todo.map((t) => t.id),
    doing: columns.doing.map((t) => t.id), done: columns.done.map((t) => t.id),
  };
}

const PREFIX = "column:";
export const columnIdOf = (status: TaskStatus): string => `${PREFIX}${status}`;
export function statusOfColumnId(id: string): TaskStatus | null {
  const s = id.startsWith(PREFIX) ? id.slice(PREFIX.length) : "";
  return (TASK_STATUSES as readonly string[]).includes(s) ? (s as TaskStatus) : null;
}

/** The column holding a task id in `order`. */
const taskColumn = (order: BoardOrder, id: string): TaskStatus | null =>
  TASK_STATUSES.find((s) => order[s].includes(id)) ?? null;

/** The column holding `id`, where `id` is a task id in `order` or a column id. */
export function containerOf(order: BoardOrder, id: string): TaskStatus | null {
  return statusOfColumnId(id) ?? taskColumn(order, id);
}

/** A moves item from index `from` to index `to`, as dnd-kit's arrayMove does. */
function move(list: readonly string[], from: number, to: number): string[] {
  const out = list.slice();
  out.splice(to, 0, out.splice(from, 1)[0]);
  return out;
}

/**
 * The arrangement while `activeId` is over `overId`. Over a column id: to the end of that column. Over a task:
 * before that task (in its column; arrayMove within the same column). Returns the SAME `order` reference when
 * nothing changes (unknown ids, over itself, already there), so a setState with it does not re-render.
 */
export function dragOver(order: BoardOrder, activeId: string, overId: string): BoardOrder {
  const from = taskColumn(order, activeId);
  if (from === null || overId === activeId) return order;
  const colTarget = statusOfColumnId(overId);
  const to = colTarget ?? taskColumn(order, overId);
  if (to === null) return order;
  if (to === from) {
    const list = order[from];
    const a = list.indexOf(activeId);
    const b = colTarget ? list.length - 1 : list.indexOf(overId);
    return a === b ? order : { ...order, [from]: move(list, a, b) };
  }
  const rest = order[from].filter((id) => id !== activeId);
  const dest = order[to].slice();
  const at = colTarget ? dest.length : dest.indexOf(overId);
  dest.splice(at, 0, activeId);
  return { ...order, [from]: rest, [to]: dest };
}

/**
 * Where to send a drop, from the final arrangement. status = the column holding activeId. beforeId is the next
 * task in the FULL column (all tasks, not just the shown ones), so a drop on a filtered or capped board lands
 * right: if a shown task follows activeId, it is that task; else, if a shown task precedes it, the task that
 * follows that one in the full column (skipping activeId), or null; else (nothing else shown) null = end of column.
 * null when activeId is not in the order.
 */
export function dropTarget(
  order: BoardOrder, activeId: string, allTasks: readonly { id: string; status: TaskStatus }[],
): { status: TaskStatus; beforeId: string | null } | null {
  const status = taskColumn(order, activeId);
  if (status === null) return null;
  const col = order[status];
  const i = col.indexOf(activeId);
  if (i < col.length - 1) return { status, beforeId: col[i + 1] };
  if (i === 0) return { status, beforeId: null };
  const full = allTasks.filter((t) => t.status === status && t.id !== activeId).map((t) => t.id);
  const at = full.indexOf(col[i - 1]);
  return { status, beforeId: at >= 0 && at < full.length - 1 ? full[at + 1] : null };
}

/** True when two arrangements hold the same ids in the same places. A drop that leaves the board as it was is not a move. */
export const sameOrder = (a: BoardOrder, b: BoardOrder): boolean =>
  TASK_STATUSES.every((s) => a[s].length === b[s].length && a[s].every((id, i) => id === b[s][i]));

/**
 * A push arrived mid-drag. `fresh` is orderOf() of the new columns. With no active drag, or the active task gone,
 * the result is `fresh`. Otherwise `fresh` with activeId kept in the column where `order` has it, before the id
 * that follows it in `order` when that id is in the same fresh column, else at its end. Ids that are gone drop out,
 * new ids appear where `fresh` has them. Returns `order` itself when the result is equal to it.
 */
export function reconcile(order: BoardOrder, fresh: BoardOrder, activeId: string | null): BoardOrder {
  const keep = (next: BoardOrder): BoardOrder => (sameOrder(order, next) ? order : next);
  const held = activeId === null ? null : taskColumn(order, activeId);
  if (activeId === null || held === null || taskColumn(fresh, activeId) === null) return keep(fresh);
  const out: BoardOrder = { backlog: [], todo: [], doing: [], done: [] };
  for (const s of TASK_STATUSES) out[s] = fresh[s].filter((id) => id !== activeId);
  const after = order[held][order[held].indexOf(activeId) + 1];
  const at = after === undefined ? -1 : out[held].indexOf(after);
  out[held].splice(at < 0 ? out[held].length : at, 0, activeId);
  return keep(out);
}

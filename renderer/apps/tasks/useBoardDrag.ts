import { useCallback, useEffect, useRef, useState } from "react";
import {
  KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent, type DragOverEvent, type DragStartEvent,
} from "@dnd-kit/core";
import { sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { TASK_STATUSES, type TaskStatus, type TaskView } from "../../../shared/tasks/tasks";
import { containerOf, dragOver, dropTarget, orderOf, reconcile, type BoardOrder } from "./boardDnd";
import type { TaskSpot } from "./boardAnnouncements";

type Columns = Record<TaskStatus, TaskView[]>;

/** True when dropping `id` at `target` leaves the task where it already is in the full list. */
function unchanged(all: readonly TaskView[], id: string, target: { status: TaskStatus; beforeId: string | null }): boolean {
  const task = all.find((t) => t.id === id);
  if (!task || task.status !== target.status) return false;
  const col = all.filter((t) => t.status === target.status);
  return (col[col.findIndex((t) => t.id === id) + 1]?.id ?? null) === target.beforeId;
}

/**
 * Drag state of the board: ids per column while a card is lifted, the sensors, the dnd-kit handlers and where a
 * task sits (for announcements). A drop calls onPlace once; onDragActive tells the app to withhold shortcuts.
 */
export function useBoardDrag(
  columns: Columns, all: readonly TaskView[], tasksById: ReadonlyMap<string, TaskView>,
  onPlace: ((id: string, status: TaskStatus, beforeId: string | null) => void) | undefined,
  onDragActive: ((active: boolean) => void) | undefined,
) {
  const [order, setOrderState] = useState<BoardOrder>(() => orderOf(columns));
  const [activeId, setActiveId] = useState<string | null>(null);
  const orderRef = useRef(order);
  const activeRef = useRef<string | null>(null);
  const setOrder = useCallback((next: BoardOrder) => { orderRef.current = next; setOrderState(next); }, []);
  const setActive = useCallback((id: string | null) => { activeRef.current = id; setActiveId(id); }, []);

  useEffect(() => { setOrder(reconcile(orderRef.current, orderOf(columns), activeRef.current)); }, [columns, setOrder]);
  useEffect(() => { onDragActive?.(activeId !== null); }, [activeId, onDragActive]);
  useEffect(() => () => onDragActive?.(false), [onDragActive]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const reset = () => { setActive(null); setOrder(orderOf(columns)); };
  const handlers = {
    onDragStart(e: DragStartEvent) { setActive(String(e.active.id)); },
    onDragOver(e: DragOverEvent) {
      if (!e.over) return;
      const from = String(e.active.id), over = String(e.over.id);
      if (containerOf(orderRef.current, over) === containerOf(orderRef.current, from)) return;
      const next = dragOver(orderRef.current, from, over);
      if (next !== orderRef.current) setOrder(next);
    },
    onDragEnd(e: DragEndEvent) {
      const id = String(e.active.id);
      const next = e.over ? dragOver(orderRef.current, id, String(e.over.id)) : orderRef.current;
      const target = e.over ? dropTarget(next, id, all) : null;
      if (!target || unchanged(all, id, target)) { reset(); return; }
      setOrder(next);
      setActive(null);
      onPlace?.(id, target.status, target.beforeId);
    },
    onDragCancel: reset,
  };

  /** Where a task is in the current arrangement, for the announcements. */
  const spotOf = (id: string): TaskSpot | null => {
    const status = TASK_STATUSES.find((s) => orderRef.current[s].includes(id));
    const task = tasksById.get(id);
    if (!status || !task) return null;
    return { title: task.title, status, position: orderRef.current[status].indexOf(id) + 1, size: orderRef.current[status].length };
  };
  return { order, activeId, sensors, handlers, spotOf };
}

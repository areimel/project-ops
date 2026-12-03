import { useMemo } from "react";
import { closestCorners, DndContext, DragOverlay } from "@dnd-kit/core";
import { TASK_STATUSES, type TaskStatus, type TaskView } from "../../../shared/tasks/tasks";
import type { ProjectView } from "../../../shared/projects/view";
import { BOARD_INSTRUCTIONS, boardAnnouncements } from "./boardAnnouncements";
import { TaskCard } from "./TaskCard";
import { TaskColumn } from "./TaskColumn";
import { useBoardDrag } from "./useBoardDrag";
import { projectLabel } from "./tasksModel";

interface Props {
  /** Every task, for the drop target. */
  all: TaskView[];
  /** Filtered and capped. */
  columns: Record<TaskStatus, TaskView[]>;
  hiddenDone: number;
  onShowAllDone(): void;
  projectsById: ReadonlyMap<string, ProjectView>;
  todayKey: string;
  onOpen(id: string): void;
  onAdd(status: TaskStatus): void;
  onPlace?(id: string, status: TaskStatus, beforeId: string | null): void;
  onDragActive?(active: boolean): void;
}

const reducedMotion = (): boolean => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Four columns side by side; a card moves by dragging it (or its grip with the keyboard). */
export function TaskBoard({ all, columns, hiddenDone, onShowAllDone, projectsById, todayKey, onOpen, onAdd, onPlace, onDragActive }: Props) {
  const tasksById = useMemo(() => {
    const m = new Map<string, TaskView>();
    for (const s of TASK_STATUSES) for (const t of columns[s]) m.set(t.id, t);
    return m;
  }, [columns]);
  const { order, activeId, sensors, handlers, spotOf } = useBoardDrag(columns, all, tasksById, onPlace, onDragActive);
  const projectOf = (t: TaskView) => projectLabel(t, projectsById);
  const lifted = activeId ? tasksById.get(activeId) : undefined;
  return (
    <DndContext id="tasks-board" sensors={sensors} collisionDetection={closestCorners} {...handlers}
      accessibility={{ announcements: boardAnnouncements(spotOf), screenReaderInstructions: { draggable: BOARD_INSTRUCTIONS } }}>
      <div className="tasks-board">
        {TASK_STATUSES.map((s) => (
          <TaskColumn key={s} status={s} ids={order[s]} tasksById={tasksById} projectOf={projectOf} todayKey={todayKey}
            hiddenDone={hiddenDone} onShowAllDone={onShowAllDone} onAdd={onAdd} onOpen={onOpen}
            receiving={activeId !== null && order[s].includes(activeId)} />
        ))}
      </div>
      <DragOverlay dropAnimation={reducedMotion() ? null : undefined}>
        {lifted && <TaskCard task={lifted} project={projectOf(lifted)} todayKey={todayKey} onOpen={onOpen} overlay />}
      </DragOverlay>
    </DndContext>
  );
}

import { useMemo } from "react";
import { TASK_STATUSES, type TaskStatus, type TaskView } from "../../../shared/tasks/tasks";
import type { ProjectView } from "../../../shared/projects/view";
import { TaskColumn } from "./TaskColumn";
import { projectLabel } from "./tasksModel";

interface Props {
  /** Every task, for the drop target (used once drag and drop is wired). */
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

/** Four columns side by side. Moving a task is done in the edit dialog until drag and drop is added. */
export function TaskBoard({ columns, hiddenDone, onShowAllDone, projectsById, todayKey, onOpen, onAdd }: Props) {
  const tasksById = useMemo(() => {
    const m = new Map<string, TaskView>();
    for (const s of TASK_STATUSES) for (const t of columns[s]) m.set(t.id, t);
    return m;
  }, [columns]);
  const projectOf = (t: TaskView) => projectLabel(t, projectsById);
  return (
    <div className="tasks-board">
      {TASK_STATUSES.map((s) => (
        <TaskColumn key={s} status={s} ids={columns[s].map((t) => t.id)} tasksById={tasksById} projectOf={projectOf}
          todayKey={todayKey} hiddenDone={hiddenDone} onShowAllDone={onShowAllDone} onAdd={onAdd} onOpen={onOpen} />
      ))}
    </div>
  );
}

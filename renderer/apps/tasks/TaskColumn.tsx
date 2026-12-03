import { useDroppable } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { STATUS_LABELS, type TaskStatus, type TaskView } from "../../../shared/tasks/tasks";
import { Button } from "../../components/common/Button";
import { IconButton } from "../../components/common/IconButton";
import { columnIdOf } from "./boardDnd";
import { SortableTaskCard } from "./SortableTaskCard";
import { cx } from "../../utils/cx";
import type { ProjectLabel } from "./tasksModel";

interface Props {
  status: TaskStatus;
  ids: string[];
  tasksById: ReadonlyMap<string, TaskView>;
  projectOf(task: TaskView): ProjectLabel | null;
  todayKey: string;
  hiddenDone: number;
  onShowAllDone(): void;
  onAdd(status: TaskStatus): void;
  onOpen(id: string): void;
  /** A lifted card is in this column right now. */
  receiving?: boolean;
}

/** One column: heading with the count, an add button, its cards, and for Done the "Show all" button. */
export function TaskColumn({ status, ids, tasksById, projectOf, todayKey, hiddenDone, onShowAllDone, onAdd, onOpen, receiving }: Props) {
  const { setNodeRef } = useDroppable({ id: columnIdOf(status) });
  const label = STATUS_LABELS[status];
  const shown = ids.length + (status === "done" ? hiddenDone : 0);
  return (
    <section className={cx("tasks-column", receiving && "tasks-column-over")} aria-label={label} data-status={status}>
      <header className="tasks-column-head">
        <h2 className="tasks-column-title">{label}</h2>
        <span className="tasks-column-count label" aria-label={`${shown} tasks`}>{shown}</span>
        <IconButton icon="plus" label={`Add task to ${label}`} onClick={() => onAdd(status)} />
      </header>
      <div ref={setNodeRef} className="tasks-column-list scroll-area">
        <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        {ids.length === 0 && <p className="tasks-column-empty hint">No tasks here.</p>}
        {ids.map((id) => {
          const task = tasksById.get(id);
          return task ? <SortableTaskCard key={id} task={task} project={projectOf(task)} todayKey={todayKey} onOpen={onOpen} /> : null;
        })}
        </SortableContext>
        {status === "done" && hiddenDone > 0 && (
          <Button variant="quiet" className="tasks-column-more" onClick={onShowAllDone}>Show all {shown}</Button>
        )}
      </div>
    </section>
  );
}

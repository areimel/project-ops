import type { ReactNode } from "react";
import type { TaskView } from "../../../shared/tasks/tasks";
import { PRIORITY_LABELS } from "../../../shared/tasks/tasks";
import { Badge } from "../../components/common/Badge";
import { Card } from "../../components/common/Card";
import { cx } from "../../utils/cx";
import { dueLabel, priorityTone, REMOVED_PROJECT, type ProjectLabel } from "./tasksModel";
import "./taskCard.css";

export interface TaskCardProps {
  task: TaskView;
  project: ProjectLabel | null;
  todayKey: string;
  onOpen(id: string): void;
  /** The drag grip, given by the sortable wrapper. */
  handle?: ReactNode;
  /** The placeholder left in the list while the card is lifted. */
  dragging?: boolean;
  /** The lifted copy under the pointer. */
  overlay?: boolean;
  /** The dossier cell and the feed: no notes excerpt (a project label shows only when `project` is given). */
  compact?: boolean;
  /** Shown before the title (the dashboard feed's check box). */
  lead?: ReactNode;
}

/** One task on the board or in a project's dossier. Presentational: the title opens the task. */
export function TaskCard({ task, project, todayKey, onOpen, handle, dragging, overlay, compact, lead }: TaskCardProps) {
  const due = dueLabel(task, todayKey);
  const tone = priorityTone(task.priority);
  const notes = task.notes.trim();
  return (
    <Card className={cx("tasks-card", dragging && "tasks-card-dragging", overlay && "tasks-card-overlay", compact && "tasks-card-compact")}
      muted={task.status === "done"}>
      <div className="tasks-card-head">
        {lead && <span className="tasks-card-lead">{lead}</span>}
        <button type="button" className="tasks-card-title" onClick={() => onOpen(task.id)}>{task.title}</button>
        {handle && <span className="tasks-card-grip">{handle}</span>}
      </div>
      {!compact && notes !== "" && <p className="tasks-card-notes">{notes}</p>}
      <div className="tasks-card-meta">
        {tone && (
          <span className={cx("tasks-card-priority", `tone-${tone}`)}>
            <span className="tasks-card-priority-dot" aria-hidden="true" />{PRIORITY_LABELS[task.priority]}
          </span>
        )}
        {due && <span className={cx("tasks-card-due", due.tone && `tone-${due.tone}`)}>{due.text}</span>}
        {project && (
          <span className={cx("tasks-card-project", project.removed && "tasks-card-project-removed")}>
            {project.removed ? REMOVED_PROJECT : project.name}
          </span>
        )}
      </div>
      {task.tags.length > 0 && (
        <div className="tasks-card-tags chip-row">
          {task.tags.map((t) => <Badge key={t} variant="tag">{t}</Badge>)}
        </div>
      )}
    </Card>
  );
}

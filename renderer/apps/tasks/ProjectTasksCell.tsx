import { Fragment, useMemo } from "react";
import { localDayKey } from "../../../shared/projects/record";
import { STATUS_LABELS } from "../../../shared/tasks/tasks";
import { Button } from "../../components/common/Button";
import { cellIcon } from "../projects/dossier/dossierModel";
import { MosaicCell } from "../../components/common/Mosaic";
import { useNow } from "../../hooks/useNow";
import { useAttempt } from "../../hooks/useAttempt";
import { useProjects } from "../../hooks/useProjects";
import { useTasks } from "../../hooks/useTasks";
import { useShell } from "../../shell/ShellContext";
import { plural } from "../../utils/plural";
import { TaskCard } from "./TaskCard";
import { DEFAULT_FILTERS, projectTasks } from "./tasksModel";
import { openTasksBoard } from "./tasksViewStore";
import { useTaskEditor } from "./useTaskEditor";
import "./tasksCell.css";

const MAX_SHOWN = 6;

/** A project's open tasks in its dossier: compact cards under their status, add a task, open the board on this project. */
export function ProjectTasksCell({ projectId }: { projectId: string }) {
  const api = useTasks();
  const { projects } = useProjects();
  const { navigate } = useShell();
  const attempt = useAttempt();
  const editor = useTaskEditor({ api, attempt, projects });
  const todayKey = localDayKey(useNow());
  const { open, done } = useMemo(() => {
    const mine = projectTasks(api.tasks, projectId);
    return { open: mine.filter((t) => t.status !== "done"), done: mine.filter((t) => t.status === "done").length };
  }, [api.tasks, projectId]);
  const shown = open.slice(0, MAX_SHOWN);
  const openBoard = () => openTasksBoard(navigate, { ...DEFAULT_FILTERS, project: projectId });
  return (
    <MosaicCell label="Tasks" icon={cellIcon("tasks")} span={12} className="tasks-cell">
      {shown.length === 0 ? (
        <p className="hint tasks-cell-empty">{done > 0 ? "No open tasks" : "No tasks for this project yet"}</p>
      ) : (
        <div className="tasks-cell-list">
          {shown.map((t, i) => (
            <Fragment key={t.id}>
              {(i === 0 || shown[i - 1].status !== t.status) && <span className="label">{STATUS_LABELS[t.status]}</span>}
              <TaskCard task={t} project={null} todayKey={todayKey} onOpen={editor.edit} compact />
            </Fragment>
          ))}
        </div>
      )}
      {open.length > MAX_SHOWN && <p className="hint tasks-cell-more">+{open.length - MAX_SHOWN} more open</p>}
      {done > 0 && <p className="hint">{plural(done, "task", "tasks")} done</p>}
      <div className="btn-row tasks-cell-actions">
        <Button variant="quiet" icon="plus" onClick={() => editor.create({ projectId, status: "todo" })}>Add task</Button>
        <Button variant="quiet" icon="kanban" onClick={openBoard}>Open board</Button>
      </div>
      {editor.dialog}
    </MosaicCell>
  );
}

import { useMemo } from "react";
import { localDayKey } from "../../../../shared/projects/record";
import { Button } from "../../../components/common/Button";
import { Checkbox } from "../../../components/common/Checkbox";
import { MosaicCell } from "../../../components/common/Mosaic";
import { Spinner } from "../../../components/common/Spinner";
import { useAttempt } from "../../../hooks/useAttempt";
import { useProjects } from "../../../hooks/useProjects";
import { useTasks } from "../../../hooks/useTasks";
import { useShell } from "../../../shell/ShellContext";
import { TaskCard } from "../../tasks/TaskCard";
import { feedTasks, projectLabel, tasksIntel, undoTarget } from "../../tasks/tasksModel";
import { openTasksBoard } from "../../tasks/tasksViewStore";
import { useTaskEditor } from "../../tasks/useTaskEditor";
import { PanelCount, PanelHint } from "../PanelParts";
import "../panels.css";
import "./taskFeed.css";

/** The dashboard's task feed: the open tasks that matter most, each with a check box to mark it done (with Undo). */
export function TaskFeed({ span, narrowSpan }: { span?: number; narrowSpan?: 6 | 12 }) {
  const api = useTasks();
  const { projects } = useProjects();
  const { navigate, toast } = useShell();
  const attempt = useAttempt();
  const editor = useTaskEditor({ api, attempt, projects });
  const todayKey = localDayKey(Date.now());
  const projectsById = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);
  const { shown, more } = useMemo(() => feedTasks(api.tasks, todayKey), [api.tasks, todayKey]);
  const open = tasksIntel(api.tasks, todayKey).open;

  const markDone = (id: string, title: string) => {
    const back = undoTarget(api.tasks, id);
    void attempt(() => api.place(id, "done", null)).then((ok) => {
      if (!ok || !back) return;
      toast("info", "Marked done", {
        label: "Undo", run: () => void attempt(() => api.place(id, back.status, back.beforeId), `Moved "${title}" back`),
      });
    });
  };

  const body = api.status === "loading" ? (
    <div className="dashboard-feed-state"><Spinner label="Loading tasks" /></div>
  ) : api.status === "error" ? (
    <p className="hint dashboard-panel-hint">Your tasks could not be loaded: {api.error} <Button variant="link" onClick={() => void api.reload()}>Try again</Button></p>
  ) : shown.length === 0 ? (
    <PanelHint>No open tasks. Add one here or on the Tasks board.</PanelHint>
  ) : (
    <div className="dashboard-feed-list">
      {shown.map((t) => (
        <TaskCard key={t.id} task={t} project={projectLabel(t, projectsById)} todayKey={todayKey} onOpen={editor.edit} compact
          lead={<Checkbox checked={false} label={`Mark ${t.title} done`} hideLabel onChange={() => markDone(t.id, t.title)} />} />
      ))}
    </div>
  );

  return (
    <MosaicCell label="Tasks" className="dashboard-feed" end={<PanelCount>{open} open</PanelCount>} span={span} narrowSpan={narrowSpan}>
      {body}
      {more > 0 && <p className="hint dashboard-feed-more">+{more} more open</p>}
      <div className="btn-row dashboard-feed-actions">
        <Button variant="quiet" icon="plus" onClick={() => editor.create({ status: "todo" })}>Add task</Button>
        <Button variant="quiet" icon="kanban" onClick={() => openTasksBoard(navigate)}>Open board</Button>
      </div>
      {editor.dialog}
    </MosaicCell>
  );
}

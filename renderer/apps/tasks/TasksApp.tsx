import { useEffect, useMemo, useRef, useState } from "react";
import type { TaskStatus } from "../../../shared/tasks/tasks";
import { localDayKey } from "../../../shared/projects/record";
import { Button } from "../../components/common/Button";
import { EmptyState } from "../../components/common/EmptyState";
import { Spinner } from "../../components/common/Spinner";
import { useNow } from "../../hooks/useNow";
import { useAttempt } from "../../hooks/useAttempt";
import { useProjects } from "../../hooks/useProjects";
import { useTasks } from "../../hooks/useTasks";
import { useCommandHandlers, useShell, useTitleInfo } from "../../shell/ShellContext";
import { plural } from "../../utils/plural";
import { TaskBoard } from "./TaskBoard";
import { TasksToolbar } from "./TasksToolbar";
import { useTaskEditor } from "./useTaskEditor";
import { boardColumns, capDone, DEFAULT_FILTERS, NO_PROJECT, filterTasks, filtersActive, projectOptions, taskCounts, type TaskFilters } from "./tasksModel";
import { loadTaskView, saveTaskView } from "./tasksViewStore";
import "./tasks.css";

/** The kanban board: four columns of task cards, filtered by search, project and priority. */
export default function TasksApp() {
  const api = useTasks();
  const { tasks, status } = api;
  const { projects } = useProjects();
  const { route, confirm } = useShell();
  const attempt = useAttempt();
  const searchRef = useRef<HTMLInputElement>(null);
  const [filters, setFilters] = useState<TaskFilters>(() => loadTaskView().filters);
  const [showAllDone, setShowAllDone] = useState(false);
  const [dragging, setDragging] = useState(false);
  const todayKey = localDayKey(useNow());

  useEffect(() => saveTaskView({ filters }), [filters]);

  const open = useMemo(() => tasks.filter((t) => t.status !== "done").length, [tasks]);
  useTitleInfo({ count: status === "ready" ? `${open} open` : undefined });

  const projectsById = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);
  const options = useMemo(() => projectOptions(projects, filters.project), [projects, filters.project]);
  const counts = useMemo(() => taskCounts(tasks), [tasks]);
  const shown = useMemo(() => filterTasks(tasks, filters, projectsById), [tasks, filters, projectsById]);
  const { columns, hiddenDone } = useMemo(() => capDone(boardColumns(shown), showAllDone), [shown, showAllDone]);

  const editor = useTaskEditor({ api, attempt, projects });
  const editing = Boolean(editor.dialog);

  // A deep link opens that task's dialog (an unknown id just shows the board). A new route object per navigation.
  useEffect(() => {
    if (route.view === "app" && route.recordId && status === "ready") editor.edit(route.recordId);
  }, [route, status === "ready"]);

  const add = (s: TaskStatus) => editor.create({ status: s, projectId: filters.project && filters.project !== NO_PROJECT ? filters.project : null });
  const clearDone = async () => {
    const ok = await confirm({
      title: "Clear done tasks?", body: `This removes ${plural(counts.done, "done task", "done tasks")}. It cannot be undone.`,
      confirmLabel: "Clear done", danger: true,
    });
    if (ok) void attempt(api.clearDone, (n) => `Cleared ${plural(n, "task", "tasks")}`);
  };
  const clear = () => setFilters(DEFAULT_FILTERS);
  const idle = !editing && !dragging;
  useCommandHandlers(idle ? {
    "tasks.new": () => add("todo"),
    "tasks.search": () => { searchRef.current?.focus(); searchRef.current?.select(); },
    ...(filtersActive(filters) ? { "tasks.clear-filters": clear } : {}),
  } : filtersActive(filters) ? { "tasks.clear-filters": clear } : {});

  if (status === "loading") {
    return <div className="app-root tasks tasks-center"><Spinner label="Loading tasks" /></div>;
  }
  if (status === "error") {
    return (
      <div className="app-root tasks tasks-center">
        <EmptyState icon="warning-box" title="Tasks could not be loaded" body={api.error ?? undefined}
          action={<Button variant="quiet" icon="reload" onClick={() => void api.reload()}>Try again</Button>} />
      </div>
    );
  }
  if (tasks.length === 0) {
    return (
      <div className="app-root tasks tasks-center">
        <EmptyState icon="kanban" title="No tasks yet" body="Plan the work on your projects as cards on a board: backlog, to do, in progress and done."
          action={<Button variant="primary" icon="plus" onClick={() => add("todo")}>New task</Button>} />
        {editor.dialog}
      </div>
    );
  }
  return (
    <div className="app-root tasks">
      <TasksToolbar filters={filters} onFilters={setFilters} projectOptions={options} doneCount={counts.done}
        onNew={() => add("todo")} onClearDone={() => void clearDone()} searchRef={searchRef} />
      <TaskBoard all={tasks} columns={columns} hiddenDone={hiddenDone} onShowAllDone={() => setShowAllDone(true)}
        projectsById={projectsById} todayKey={todayKey} onOpen={editor.edit} onAdd={add} onPlace={(id, st, before) => void attempt(() => api.place(id, st, before))} onDragActive={setDragging} />
      {editor.dialog}
    </div>
  );
}

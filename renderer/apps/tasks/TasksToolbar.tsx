import type { RefObject } from "react";
import { TASK_PRIORITIES, PRIORITY_LABELS } from "../../../shared/tasks/tasks";
import { Badge } from "../../components/common/Badge";
import { Button } from "../../components/common/Button";
import { Dropdown, type Option } from "../../components/common/Dropdown";
import { TextField } from "../../components/common/TextField";
import { Toolbar } from "../../components/common/Toolbar";
import { useHint } from "../../shell/ShellContext";
import { DEFAULT_FILTERS, filtersActive, type TaskFilters } from "./tasksModel";

interface Props {
  filters: TaskFilters;
  onFilters(f: TaskFilters): void;
  projectOptions: Option<string>[];
  doneCount: number;
  onNew(): void;
  onClearDone(): void;
  searchRef: RefObject<HTMLInputElement | null>;
}

/** Search, project and priority filters, New task and Clear done. */
export function TasksToolbar({ filters, onFilters, projectOptions, doneCount, onNew, onClearDone, searchRef }: Props) {
  const hint = useHint();
  const selected = filters.project ?? "";
  const projectLabel = projectOptions.find((o) => o.value === selected)?.label ?? "All projects";
  const togglePriority = (p: (typeof TASK_PRIORITIES)[number]) => {
    const has = filters.priorities.includes(p);
    const next = has ? filters.priorities.filter((x) => x !== p) : TASK_PRIORITIES.filter((x) => x === p || filters.priorities.includes(x));
    onFilters({ ...filters, priorities: next });
  };
  return (
    <Toolbar label="Tasks" inset="page" className="tasks-toolbar">
      <TextField className="tasks-search" type="search" label="Search tasks" hideLabel placeholder="Search tasks"
        title={hint("tasks.search")} value={filters.query} onChange={(q) => onFilters({ ...filters, query: q })} ref={searchRef}
        onKeyDown={(e) => { if (e.key === "Escape" && filters.query) { e.stopPropagation(); onFilters({ ...filters, query: "" }); } }} />
      <Dropdown className="tasks-project" label="Filter by project" buttonText={projectLabel} options={projectOptions} selected={selected}
        onSelect={(v) => onFilters({ ...filters, project: v === "" ? null : v })} />
      <div className="tasks-toolbar-priorities" role="group" aria-label="Priority">
        {TASK_PRIORITIES.map((p) => (
          <Badge key={p} variant="outline" pressed={filters.priorities.includes(p)} onClick={() => togglePriority(p)}>{PRIORITY_LABELS[p]}</Badge>
        ))}
      </div>
      {filtersActive(filters) && <Button variant="link" onClick={() => onFilters(DEFAULT_FILTERS)}>Clear filters</Button>}
      <div className="tasks-toolbar-end">
        <Button variant="quiet" disabled={doneCount === 0} onClick={onClearDone}>Clear done</Button>
        <Button variant="primary" icon="plus" title={hint("tasks.new")} onClick={onNew}>New task</Button>
      </div>
    </Toolbar>
  );
}

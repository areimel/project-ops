import { useEffect, useMemo, useState, type ReactNode } from "react";
import type { ProjectView } from "../../../shared/projects/view";
import type { useAttempt } from "../../hooks/useAttempt";
import type { useTasks } from "../../hooks/useTasks";
import { useShell } from "../../shell/ShellContext";
import { editTargetGone } from "../../utils/editTarget";
import { TaskDialog } from "./TaskDialog";
import type { TaskDefaults } from "./taskDraft";
import { allTaskTags, projectOptions } from "./tasksModel";

interface Inputs {
  api: ReturnType<typeof useTasks>;
  attempt: ReturnType<typeof useAttempt>;
  projects: ProjectView[];
}

type Editing = { kind: "edit"; id: string } | { kind: "new"; defaults?: TaskDefaults } | null;

/**
 * The task dialog for any screen that shows tasks: which task is edited (or created), the suggestions, and remove
 * with an Undo toast. Render `dialog` once in the screen.
 */
export function useTaskEditor({ api, attempt, projects }: Inputs): { dialog: ReactNode; edit(id: string): void; create(defaults?: TaskDefaults): void } {
  const { toast } = useShell();
  const [editing, setEditing] = useState<Editing>(null);
  const { tasks, status } = api;
  const editingId = editing?.kind === "edit" ? editing.id : null;
  const gone = editTargetGone(status, editingId, tasks.map((t) => t.id));
  useEffect(() => { if (gone) setEditing(null); }, [gone]);
  const task = editingId ? tasks.find((x) => x.id === editingId) ?? null : null;
  const tagSuggestions = useMemo(() => allTaskTags(tasks), [tasks]);
  const options = useMemo(() => projectOptions(projects, task?.projectId ?? null), [projects, task?.projectId]);

  const remove = (id: string, title: string) => {
    setEditing(null);
    void attempt(() => api.remove(id)).then((ok) => {
      if (ok) toast("info", `Removed ${title}`, { label: "Undo", run: () => void attempt(() => api.restore(id), "Restored") });
    });
  };

  const close = () => setEditing(null);
  let dialog: ReactNode = null;
  if (editing?.kind === "new") {
    dialog = (
      <TaskDialog key="new" task={null} defaults={editing.defaults} projectOptions={options} tagSuggestions={tagSuggestions}
        onClose={close} onSave={(patch) => attempt(() => api.create(patch), "Task added")} />
    );
  } else if (task) {
    dialog = (
      <TaskDialog key={task.id} task={task} projectOptions={options} tagSuggestions={tagSuggestions} onClose={close}
        onRemove={() => remove(task.id, task.title)} onSave={(patch) => attempt(() => api.update(task.id, patch), "Saved")} />
    );
  }
  return { dialog, edit: (id) => setEditing({ kind: "edit", id }), create: (defaults) => setEditing({ kind: "new", defaults }) };
}

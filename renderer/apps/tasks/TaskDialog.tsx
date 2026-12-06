import { useMemo, useState } from "react";
import { PRIORITY_LABELS, STATUS_LABELS, TASK_LIMITS, TASK_PRIORITIES, TASK_STATUSES, type TaskPatch, type TaskPriority, type TaskStatus, type TaskView } from "../../../shared/tasks/tasks";
import { Dropdown, type Option } from "../../components/common/Dropdown";
import { Field } from "../../components/common/Field";
import { FormDialog } from "../../components/common/FormDialog";
import { Segmented } from "../../components/common/Segmented";
import { TagInput } from "../../components/common/TagInput";
import { TextArea } from "../../components/common/TextArea";
import { TextField } from "../../components/common/TextField";
import { draftOf, draftPatch, draftProblem, newDraft, type TaskDefaults, type TaskDraft } from "./taskDraft";
import { NO_PROJECT, REMOVED_PROJECT } from "./tasksModel";

const STATUS_OPTIONS = TASK_STATUSES.map((s: TaskStatus) => ({ value: s, label: STATUS_LABELS[s] }));
const PRIORITY_OPTIONS = TASK_PRIORITIES.map((p: TaskPriority) => ({ value: p, label: PRIORITY_LABELS[p] }));

interface Props {
  /** The task being edited; null for a new one. */
  task: TaskView | null;
  defaults?: TaskDefaults;
  /** From projectOptions: the dialog drops "All projects" and uses "" for "No project". */
  projectOptions: Option<string>[];
  tagSuggestions: string[];
  onClose(): void;
  /** Resolves true when saved; the dialog then closes. */
  onSave(patch: TaskPatch): Promise<boolean>;
  onRemove?(): void;
  /** Show the dialog in place instead of over the page (the styleguide). */
  inline?: boolean;
}

export function TaskDialog({ task, defaults, projectOptions, tagSuggestions, onClose, onSave, onRemove, inline }: Props) {
  const [draft, setDraft] = useState<TaskDraft>(() => (task ? draftOf(task) : newDraft(defaults)));
  const set = <K extends keyof TaskDraft>(key: K, value: TaskDraft[K]) => setDraft((d) => ({ ...d, [key]: value }));
  const problem = draftProblem(draft);
  const [touched, setTouched] = useState(false);
  const options = useMemo(
    () => projectOptions.filter((o) => o.value !== "").map((o) => (o.value === NO_PROJECT ? { ...o, value: "" } : o)),
    [projectOptions],
  );

  return (
    <FormDialog title={task ? "Edit task" : "New task"} saveLabel={task ? "Save changes" : "Add task"} invalid={problem !== null}
      patch={() => draftPatch(task, draft)} onSave={onSave} onRemove={task ? onRemove : undefined}
      onClose={onClose} inline={inline} formClassName="form-grid tasks-dialog">
      <TextField className="form-wide" label="Title" data-autofocus value={draft.title} onChange={(v) => { setTouched(true); set("title", v); }}
        maxLength={TASK_LIMITS.title} error={touched ? problem?.title : undefined} />
      <TextArea className="form-wide" label="Notes" value={draft.notes} rows={4} onChange={(v) => set("notes", v)} maxLength={TASK_LIMITS.notes} />
      <Field label="Status">
        <Dropdown label="Status" buttonText={STATUS_LABELS[draft.status]} options={STATUS_OPTIONS} selected={draft.status} onSelect={(v) => set("status", v)} />
      </Field>
      <Field label="Priority">
        <Segmented label="Priority" options={PRIORITY_OPTIONS} value={draft.priority} onChange={(v) => set("priority", v)} />
      </Field>
      <TextField label="Due" type="date" value={draft.due} onChange={(v) => set("due", v)} error={problem?.due} />
      <Field label="Project">
        <Dropdown label="Project" buttonText={options.find((o) => o.value === draft.projectId)?.label ?? REMOVED_PROJECT} options={options} selected={draft.projectId} onSelect={(v) => set("projectId", v)} />
      </Field>
      <TagInput className="form-wide" label="Tags" value={draft.tags} onChange={(v) => set("tags", v)} suggestions={tagSuggestions}
        max={TASK_LIMITS.tags} maxLength={TASK_LIMITS.tag} placeholder="Add a tag and press Enter" />
    </FormDialog>
  );
}

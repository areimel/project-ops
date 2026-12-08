// The Tasks screen's filters as kept in localStorage, so the dossier cell can set one before it navigates there.
import { isRecordId } from "../../../shared/collections/base";
import { TASK_PRIORITIES } from "../../../shared/tasks/tasks";
import { loadStored, saveStored, updateStored } from "../../utils/storedState";
import type { RouterAction } from "../../shell/router";
import { DEFAULT_FILTERS, NO_PROJECT, TASKS_APP_ID, type TaskFilters } from "./tasksModel";

export const TASK_VIEW_KEY = "tasks.view.v1";
export interface TaskViewState { filters: TaskFilters }

/** Never throws. query: a string, cut to 200; project: null, NO_PROJECT or a record id, else null;
 *  priorities: known values only, unique, in TASK_PRIORITIES order. */
export function healTaskView(raw: unknown): TaskViewState {
  const o = typeof raw === "object" && raw !== null && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const f = typeof o.filters === "object" && o.filters !== null && !Array.isArray(o.filters) ? (o.filters as Record<string, unknown>) : {};
  const sent = Array.isArray(f.priorities) ? f.priorities : [];
  return {
    filters: {
      query: typeof f.query === "string" ? f.query.slice(0, 200) : DEFAULT_FILTERS.query,
      project: f.project === NO_PROJECT ? NO_PROJECT : isRecordId(f.project) ? f.project : null,
      priorities: TASK_PRIORITIES.filter((p) => sent.includes(p)),
    },
  };
}

export const loadTaskView = (): TaskViewState => loadStored(TASK_VIEW_KEY, healTaskView);
export const saveTaskView = (s: TaskViewState): void => saveStored(TASK_VIEW_KEY, s);

/** For another screen (the dossier cell) before it navigates to the board. */
export function updateStoredTaskFilters(change: (f: TaskFilters) => TaskFilters): void {
  updateStored(TASK_VIEW_KEY, healTaskView, (s) => ({ ...s, filters: change(s.filters) }));
}

/** Set the board's stored filters (the defaults unless given), then open the Tasks screen. */
export function openTasksBoard(navigate: (action: RouterAction) => void, filters: TaskFilters = DEFAULT_FILTERS): void {
  updateStoredTaskFilters(() => filters);
  navigate({ type: "open", appId: TASKS_APP_ID });
}

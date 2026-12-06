// The Projects screen's filters and sort as kept in localStorage, so another screen can set a filter before it
// navigates there. Every read is healed; storage that is off or full just means the view is not remembered.
import { loadStored, saveStored, updateStored } from "../../utils/storedState";
import { VIEW_STATE_KEY, healViewState, type ViewState } from "./filterState";
import type { ProjectFilters } from "./projectsModel";

export function loadViewState(): ViewState {
  return loadStored(VIEW_STATE_KEY, healViewState);
}

export function saveViewState(state: ViewState): void {
  saveStored(VIEW_STATE_KEY, state);
}

/** Change the stored filters; the Projects screen reads them when it next mounts. */
export function updateStoredFilters(update: (f: ProjectFilters) => ProjectFilters): void {
  updateStored(VIEW_STATE_KEY, healViewState, (s) => ({ ...s, filters: update(s.filters) }));
}

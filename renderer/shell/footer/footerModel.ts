// The footer's cells: what they say. Pure.
import type { Route } from "../router";
import type { SaveState, TitleInfo } from "../ShellContext";

export const SAVE_LABEL: Record<SaveState, string> = {
  saved: "Saved", saving: "Saving", unsaved: "Unsaved changes", error: "Save failed",
};

/** The tone the footer state is drawn in; "unsaved" and the plain version text are drawn by their own rules over muted. */
export function stateTone(tone: SaveState | "plain"): "success" | "danger" | "muted" {
  return tone === "saved" ? "success" : tone === "error" ? "danger" : "muted";
}

export interface FooterState { label: string; tone: SaveState | "plain" }

export interface FooterModel {
  /** The screen's count ("12 projects"), when it reports one. */
  count?: string;
  /** The save state while an app reports one, else the short version ("v1.2.3"). */
  state: FooterState;
}

/** Pure: the count and the version or save state. Settings has neither a count nor a save state. */
export function footerModel(route: Route, info: TitleInfo, version: string): FooterModel {
  const plain: FooterState = { label: `v${version}`, tone: "plain" };
  if (route.view === "settings") return { state: plain };
  return {
    count: info.count,
    state: info.saveState ? { label: SAVE_LABEL[info.saveState], tone: info.saveState } : plain,
  };
}

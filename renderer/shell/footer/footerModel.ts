// The footer's cells: what they say. Pure.
import type { Route } from "../router";
import type { SaveState, TitleInfo } from "../ShellContext";
import { timeAgo } from "../../utils/timeAgo";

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

// ---- refresh

/** When each part of the app's data was last refreshed (null: never). */
/** A part that is missing is a feature that is off. */
export interface RefreshTimes { projects: number | null; usage?: number | null; news?: number | null }

const PART_LABEL: Record<keyof RefreshTimes, string> = { projects: "Projects", usage: "Usage", news: "News" };

/** A rescan needs a scan folder to walk and no scan already running. */
export function canRescan(scanning: boolean, roots: number): boolean {
  return !scanning && roots > 0;
}

/**
 * The Last refreshed cell: the oldest part that has ever run, so a stale scan is not hidden behind the news
 * schedule; "Refreshing…" while any part runs. The title lists every part.
 */
export function lastRefreshed(times: RefreshTimes, running: boolean, now: number): { label: string; title: string } {
  const parts = (Object.keys(PART_LABEL) as (keyof RefreshTimes)[]).filter((k) => k in times);
  const title = parts.map((k) => `${PART_LABEL[k]}: ${times[k] == null ? "never" : timeAgo(times[k], now)}`).join(" · ");
  if (running) return { label: "Refreshing…", title };
  const known = parts.map((k) => times[k]).filter((t): t is number => t != null);
  const label = known.length === 0 ? "Not refreshed yet" : `Refreshed ${timeAgo(Math.min(...known), now)}`;
  return { label, title };
}

// What the dashboard shows. Pure: no React, no DOM.
import type { ProjectView } from "../../../shared/projects/view";

export const RECENT_LIMIT = 8;

export const byName = (a: { name: string }, b: { name: string }): number =>
  a.name.localeCompare(b.name, undefined, { sensitivity: "base", numeric: true });

/** Every pinned project, by name, so a tile keeps its place from day to day. */
export function pinnedTiles(projects: readonly ProjectView[]): ProjectView[] {
  return projects.filter((p) => p.pinned).sort(byName);
}

/**
 * The projects opened from the app most recently, newest first. Pinned ones are left out (they are already on
 * screen) and so are missing folders (nothing to open).
 */
export function recentTiles(projects: readonly ProjectView[], limit = RECENT_LIMIT): ProjectView[] {
  return projects
    .filter((p) => p.lastOpenedAt !== null && !p.pinned && !p.missing)
    .sort((a, b) => (b.lastOpenedAt as number) - (a.lastOpenedAt as number) || byName(a, b))
    .slice(0, limit);
}

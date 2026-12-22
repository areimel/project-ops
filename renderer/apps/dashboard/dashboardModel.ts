// What the dashboard shows. Pure: no React, no DOM.
import type { ProjectView } from "../../../shared/projects/view";
import { byName } from "../../utils/byName";

export const RECENT_LIMIT = 8;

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

import type { IconName } from "../../../components/common/Icon";
import type { ProjectView } from "../../../../shared/projects/view";

/** Pure helpers for the project dossier page. */

/** Hostname without a leading "www.", or null when there is no usable URL. */
export function siteDomain(site: string | null): string | null {
  if (!site) return null;
  try {
    const host = new URL(site).hostname.replace(/^www\./i, "");
    return host || null;
  } catch {
    return null;
  }
}

/** YYYY-MM-DD in UTC, independent of locale and time zone. */
export function formatDate(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

export interface SiteRow { key: "client" | "hosting" | "domain" | "launch"; label: string; value: string }

export function siteRows(p: Pick<ProjectView, "site" | "links">): SiteRow[] {
  const rows: SiteRow[] = [];
  if (p.site.client) rows.push({ key: "client", label: "Client", value: p.site.client });
  if (p.site.hosting) rows.push({ key: "hosting", label: "Hosting", value: p.site.hosting });
  const domain = siteDomain(p.links.site);
  if (domain) rows.push({ key: "domain", label: "Domain", value: domain });
  if (p.site.launchDate) rows.push({ key: "launch", label: "Launch", value: p.site.launchDate });
  return rows;
}

export function hasSiteDetails(p: Pick<ProjectView, "site" | "links">): boolean {
  return siteRows(p).length > 0 || p.site.services.length > 0 || p.site.notes.trim() !== "";
}

export interface TimelineEvent { key: string; label: string; at: number }

export function timeline(
  p: Pick<ProjectView, "createdAt" | "updatedAt" | "lastCommitAt" | "lastOpenedAt" | "scannedAt" | "site">,
): TimelineEvent[] {
  const events: TimelineEvent[] = [{ key: "added", label: "Added", at: p.createdAt }];
  if (p.site.launchDate) {
    const at = Date.parse(`${p.site.launchDate}T00:00:00Z`);
    if (Number.isFinite(at)) events.push({ key: "launched", label: "Launched", at });
  }
  if (p.lastCommitAt != null) events.push({ key: "commit", label: "Last commit", at: p.lastCommitAt });
  events.push({ key: "edited", label: "Last edited", at: p.updatedAt });
  if (p.lastOpenedAt != null) events.push({ key: "opened", label: "Last opened", at: p.lastOpenedAt });
  if (p.scannedAt != null) events.push({ key: "scanned", label: "Scanned", at: p.scannedAt });
  return events
    .map((e, i) => ({ e, i }))
    .sort((a, b) => a.e.at - b.e.at || a.i - b.i)
    .map(({ e }) => e);
}

/** A short "host/owner/repo" label for a remote URL, or null when there is none. */
export function remoteLabel(repo: string | null): string | null {
  if (!repo) return null;
  try {
    const u = new URL(repo);
    const path = u.pathname.replace(/^\/+|\/+$/g, "");
    const host = u.hostname.replace(/^www\./i, "");
    return path ? `${host}/${path}` : host;
  } catch {
    return repo;
  }
}

export type CellId = "git" | "site" | "stack" | "notes" | "links" | "tasks" | "timeline" | "location";

/** The mark before each dossier cell's heading. */
export const CELL_ICONS: Record<CellId, IconName> = {
  git: "git-branch", site: "globe", stack: "cpu", notes: "notes", links: "link", tasks: "kanban", timeline: "clock", location: "map-pin",
};
export const cellIcon = (id: CellId): IconName => CELL_ICONS[id];

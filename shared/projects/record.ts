// The stored project record (projects.json). Main-only: the page never receives a record, only a
// ProjectView (view.ts), and changes one only through a healed ProjectPatch (patch.ts).
import type { CollectionSpec } from "../collections/base";
import { isRecordId } from "../collections/base";
import { assignSerials } from "./serial";
import { bool, boolOrNull, isObject, isoDate, line, oneOf, strList, text, timestamp } from "../collections/heal";

export const PROJECT_LIMITS = {
  max: 2000,          // records in projects.json, hidden ones included
  name: 120,
  description: 500,
  category: 48,
  tags: 20,
  tag: 32,
  link: 2048,
  path: 4096,
  branch: 255,
  stack: 24,          // stack ids per project
  stackId: 32,
  client: 80,
  hosting: 48,
  services: 20,        // service names per project
  service: 40,
  notes: 4000,
  commitDays: 400,     // days with commits kept per project (the calendar shows one year)
  commitDayCount: 20000, // commits counted on one day, and commits read per scan
} as const;

export const PROJECT_STATUSES = ["active", "paused", "archived"] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export const PROJECT_ORIGINS = ["scan", "manual"] as const;
export type ProjectOrigin = (typeof PROJECT_ORIGINS)[number];

export const PROJECT_LINK_KEYS = ["repo", "site", "docs"] as const;
export type ProjectLinkKey = (typeof PROJECT_LINK_KEYS)[number];
export type ProjectLinks = Record<ProjectLinkKey, string | null>;   // https URLs only (healLink)

/** What `projects:open` can open a project in. */
export const OPEN_TARGETS = ["folder", "editor", "terminal"] as const;
export type OpenTarget = (typeof OPEN_TARGETS)[number];

/** Detected facts, replaced wholesale on every scan or refresh. Never edited by the user. */
export interface ProjectScan {
  name: string | null;           // the folder name; null = not scanned yet
  description: string | null;    // package.json description
  repoUrl: string | null;        // origin remote converted to https
  branch: string | null;         // null when detached or not a repo
  lastCommitAt: number | null;   // ms
  dirty: boolean | null;         // null when not a repo or git failed
  stack: string[];               // stack ids from the scan table
  scannedAt: number | null;      // ms
  commitDays: CommitDay[];       // commits per local day over the last year, oldest first; [] when not read
}

/** A local calendar day `YYYY-MM-DD` and how many commits it has (at least 1). */
export type CommitDay = [day: string, count: number];

/** The owner's site facts ("" = not set); `launchDate` is `YYYY-MM-DD`. */
export interface ProjectSite {
  client: string;
  hosting: string;
  launchDate: string | null;
  services: string[];
  notes: string;                 // multi-line
}

export interface ProjectFields {
  path: string;                  // absolute real path; main only, never sent to the page
  origin: ProjectOrigin;
  rootId: string | null;         // the scan root that found it; null for manual
  missing: boolean;              // folder absent at the last scan or refresh
  hidden: boolean;               // tombstone set by projects:remove
  name: string | null;           // user override; null = detected
  description: string | null;    // user override; null = detected
  category: string;              // "" = uncategorised
  tags: string[];
  status: ProjectStatus;
  pinned: boolean;
  site: ProjectSite;             // user values
  links: ProjectLinks;           // user values; the view falls back to scan.repoUrl for repo
  lastOpenedAt: number | null;   // ms; set by main when projects:open succeeds, never by the page
  serialNo: number | null;       // the global serial number (1..9999), assigned once by the store (assignSerials); never set by the page
  scan: ProjectScan;
}

/**
 * A network (UNC) path: two separators at the start, `\\server\share`, `//server/share` or a mix (also the
 * `\\?\` and `\\.\` device forms). Refused in stored records because on Windows merely stat-ing one opens a
 * network connection (and can hand out credentials). A project on a network share must be mapped to a drive letter.
 * (Untested on Windows: main realpaths the chosen folder, and the native realpath may turn a mapped drive back into
 * its UNC form, in which case such a folder is refused too.)
 */
export const isNetworkPath = (x: string): boolean => /^[\\/]{2}/.test(x);

/**
 * A local absolute path: POSIX `/x`, Windows `C:\x` or `C:/x`; network paths (isNetworkPath) are not. Pure string
 * test (no node:path in shared). Folders from the dialog are realpaths, so a local folder never starts with `//`.
 */
export function isAbsolutePath(x: unknown): x is string {
  return typeof x === "string" && !isNetworkPath(x) && (x.startsWith("/") || /^[A-Za-z]:[\\/]/.test(x));
}

/** The last segment of a path (`/a/b/` gives `b`); the path itself when it has no segment (`/`). */
export function folderName(path: string): string {
  const parts = path.split(/[\\/]+/).filter((s) => s !== "");
  return parts[parts.length - 1] ?? path;
}

/**
 * A safe external link, or null: a string, trimmed, at most PROJECT_LIMITS.link characters, parseable,
 * protocol exactly `https:`, a host, and no user name or password. Returns the normalised `href`.
 */
export function healLink(x: unknown): string | null {
  if (typeof x !== "string") return null;
  const s = x.trim();
  if (s === "" || s.length > PROJECT_LIMITS.link) return null;
  let url: URL;
  try { url = new URL(s); } catch { return null; }
  if (url.protocol !== "https:" || url.hostname === "" || url.username !== "" || url.password !== "") return null;
  return url.href.length > PROJECT_LIMITS.link ? null : url.href;
}

/** Each of repo, site and docs through healLink; anything else is dropped. */
export function healLinks(x: unknown): ProjectLinks {
  const o = isObject(x) ? x : {};
  return { repo: healLink(o.repo), site: healLink(o.site), docs: healLink(o.docs) };
}

/** A text override: `line()` with "" (or a non-string) meaning null, "use the detected value". */
export function overrideText(x: unknown, max: number): string | null {
  const s = line(x, max);
  return s === "" ? null : s;
}

export function emptySite(): ProjectSite {
  return { client: "", hosting: "", launchDate: null, services: [], notes: "" };
}

/** Site details from anything: each key healed on its own, missing ones empty. */
export function healSite(x: unknown): ProjectSite {
  if (!isObject(x)) return emptySite();
  return {
    client: line(x.client, PROJECT_LIMITS.client),
    hosting: line(x.hosting, PROJECT_LIMITS.hosting),
    launchDate: isoDate(x.launchDate),
    services: strList(x.services, PROJECT_LIMITS.services, PROJECT_LIMITS.service),
    notes: text(x.notes, PROJECT_LIMITS.notes),
  };
}

export function emptyScan(): ProjectScan {
  return { name: null, description: null, repoUrl: null, branch: null, lastCommitAt: null, dirty: null, stack: [], scannedAt: null, commitDays: [] };
}

export function healScan(x: unknown): ProjectScan {
  if (!isObject(x)) return emptyScan();
  return {
    name: overrideText(x.name, PROJECT_LIMITS.name),
    description: overrideText(x.description, PROJECT_LIMITS.description),
    repoUrl: healLink(x.repoUrl),
    branch: overrideText(x.branch, PROJECT_LIMITS.branch),
    lastCommitAt: timestamp(x.lastCommitAt),
    dirty: boolOrNull(x.dirty),
    stack: strList(x.stack, PROJECT_LIMITS.stack, PROJECT_LIMITS.stackId),
    scannedAt: timestamp(x.scannedAt),
    commitDays: healCommitDays(x.commitDays),
  };
}

/** The local calendar day of a time, as `YYYY-MM-DD`. */
export function localDayKey(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Valid `[day, count]` pairs only: a real date, an integer count from 1 to the cap, one per day, sorted, the newest kept. */
export function healCommitDays(x: unknown): CommitDay[] {
  if (!Array.isArray(x)) return [];
  const byDay = new Map<string, number>();
  for (const item of x) {
    if (!Array.isArray(item) || item.length !== 2) continue;
    const day = isoDate(item[0]);
    const count = item[1];
    if (day === null || byDay.has(day) || !Number.isInteger(count) || count < 1 || count > PROJECT_LIMITS.commitDayCount) continue;
    byDay.set(day, count);
  }
  return [...byDay].sort((a, b) => (a[0] < b[0] ? -1 : 1)).slice(-PROJECT_LIMITS.commitDays);
}

/** A whole stored record's fields. Never throws; null when there is no usable absolute path. */
export function healProject(raw: unknown): ProjectFields | null {
  if (!isObject(raw)) return null;
  const path = raw.path;
  if (!isAbsolutePath(path) || path.length > PROJECT_LIMITS.path || path.includes("\0")) return null;
  return {
    path,
    origin: oneOf(raw.origin, PROJECT_ORIGINS, "manual"),
    rootId: isRecordId(raw.rootId) ? raw.rootId : null,
    missing: bool(raw.missing, false),
    hidden: bool(raw.hidden, false),
    name: overrideText(raw.name, PROJECT_LIMITS.name),
    description: overrideText(raw.description, PROJECT_LIMITS.description),
    category: line(raw.category, PROJECT_LIMITS.category),
    tags: strList(raw.tags, PROJECT_LIMITS.tags, PROJECT_LIMITS.tag),
    status: oneOf(raw.status, PROJECT_STATUSES, "active"),
    pinned: bool(raw.pinned, false),
    site: healSite(raw.site),
    links: healLinks(raw.links),
    lastOpenedAt: timestamp(raw.lastOpenedAt),
    serialNo: typeof raw.serialNo === "number" && Number.isInteger(raw.serialNo) && raw.serialNo >= 1 && raw.serialNo <= 9999 ? raw.serialNo : null,
    scan: healScan(raw.scan),
  };
}

/** Not in any table the page can name: only main opens it (openCollection(projectSpec)). */
export const projectSpec: CollectionSpec<ProjectFields> = {
  name: "projects", version: 1, max: PROJECT_LIMITS.max, heal: healProject, finalize: assignSerials,
};

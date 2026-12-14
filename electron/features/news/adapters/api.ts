// The `api` kind: a provider table keyed by source.api. A new API is one entry in API_PROVIDERS.
import type { RawNewsItem } from "../../../../shared/news/items";
import type { NewsApi } from "../../../../shared/news/sources";
import { cut, parseDate } from "./adapterUtil";
import { MAX_RAW_ITEMS, NEWS_USER_AGENT, NewsParseError } from "./types";
import type { NewsAdapter, NewsAdapterSource, NewsRequest } from "./types";

interface Provider {
  requests(source: NewsAdapterSource): NewsRequest[];
  parse(bodies: readonly string[], source: NewsAdapterSource, now: number): RawNewsItem[];
}

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
const str = (x: unknown): string => (typeof x === "string" ? x : typeof x === "number" ? String(x) : "");
const json = (text: string | undefined): unknown => {
  try { return JSON.parse(text ?? ""); } catch { return undefined; }
};

// Atlassian Statuspage: incidents and scheduled maintenances.
const NOT_STATUSPAGE = "This does not look like a Statuspage site.";

function statusRequests(source: NewsAdapterSource): NewsRequest[] {
  let origin: string;
  try { origin = new URL(source.url).origin; } catch { throw new NewsParseError(NOT_STATUSPAGE); }
  const headers = { Accept: "application/json" };
  return [`${origin}/api/v2/incidents.json`, `${origin}/api/v2/scheduled-maintenances.json`].map((url) => ({ url, headers }));
}

function incidentItems(list: unknown[]): RawNewsItem[] {
  const out: RawNewsItem[] = [];
  for (const e of list) {
    if (!isObj(e)) continue;
    const title = str(e.name);
    if (!title) continue;
    const updates = Array.isArray(e.incident_updates) ? e.incident_updates : [];
    const first = updates.find(isObj);
    const status = str(e.status);
    out.push({
      guid: str(e.id),
      title: cut(title),
      url: str(e.shortlink) || null,
      summary: cut(first ? first.body : ""),
      publishedAt: parseDate(e.created_at),
      kind: "incident",
      state: status === "resolved" || status === "postmortem" ? "resolved" : "open"
    });
  }
  return out;
}

function maintenanceItems(list: unknown[]): RawNewsItem[] {
  const out: RawNewsItem[] = [];
  for (const e of list) {
    if (!isObj(e)) continue;
    const title = str(e.name);
    if (!title) continue;
    const updates = Array.isArray(e.incident_updates) ? e.incident_updates : [];
    const first = updates.find(isObj);
    const body = first ? cut(first.body) : "";
    const from = str(e.scheduled_for);
    const until = str(e.scheduled_until);
    const window = from && until ? `Scheduled ${from} to ${until}.` : from ? `Scheduled for ${from}.` : "";
    out.push({
      guid: str(e.id),
      title: cut(title),
      url: str(e.shortlink) || null,
      summary: [body, window].filter(Boolean).join(" "),
      publishedAt: parseDate(e.scheduled_for) ?? parseDate(e.created_at),
      kind: "maintenance",
      state: str(e.status) === "completed" ? "resolved" : "open"
    });
  }
  return out;
}

function statusParse(bodies: readonly string[]): RawNewsItem[] {
  const a = json(bodies[0]);
  if (!isObj(a) || !Array.isArray(a.incidents)) throw new NewsParseError(NOT_STATUSPAGE);
  const b = json(bodies[1]);
  const maint = isObj(b) && Array.isArray(b.scheduled_maintenances) ? maintenanceItems(b.scheduled_maintenances) : [];
  return [...incidentItems(a.incidents), ...maint].slice(0, MAX_RAW_ITEMS);
}

// GitHub releases of one repository.
const BAD_REPO = "Enter a repository address such as https://github.com/owner/repo.";
const OWNER = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;
const REPO = /^[A-Za-z0-9._-]{1,100}$/;

function repoOf(url: string): { owner: string; repo: string } {
  let u: URL;
  try { u = new URL(url); } catch { throw new NewsParseError(BAD_REPO); }
  if (u.hostname !== "github.com") throw new NewsParseError(BAD_REPO);
  const parts = u.pathname.split("/").filter(Boolean);
  const [owner, repo] = parts;
  const tail = parts.slice(2);
  const ok = owner && repo && OWNER.test(owner) && REPO.test(repo) && repo !== "." && repo !== ".." &&
    (tail.length === 0 || (tail.length === 1 && tail[0] === "releases"));
  if (!ok) throw new NewsParseError(BAD_REPO);
  return { owner, repo };
}

function releaseRequests(source: NewsAdapterSource): NewsRequest[] {
  const { owner, repo } = repoOf(source.url);
  return [{
    url: `https://api.github.com/repos/${owner}/${repo}/releases?per_page=30`,
    headers: { Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": NEWS_USER_AGENT }
  }];
}

function releaseParse(bodies: readonly string[]): RawNewsItem[] {
  const data = json(bodies[0]);
  if (isObj(data) && typeof data.message === "string") {
    throw new NewsParseError(/rate limit/i.test(data.message)
      ? "GitHub is limiting requests right now. Try again later."
      : "GitHub did not find that repository or its releases.");
  }
  if (!Array.isArray(data)) throw new NewsParseError("GitHub did not answer with a list of releases.");
  const out: RawNewsItem[] = [];
  for (const e of data) {
    if (!isObj(e) || e.draft === true) continue;
    const name = str(e.name) || str(e.tag_name);
    if (!name) continue;
    out.push({
      guid: str(e.id),
      title: cut(e.prerelease === true ? `${name} (pre-release)` : name),
      url: str(e.html_url) || null,
      summary: cut(e.body),
      publishedAt: parseDate(e.published_at),
      kind: "release",
      state: null
    });
    if (out.length >= MAX_RAW_ITEMS) break;
  }
  return out;
}

export const API_PROVIDERS: Record<NewsApi, Provider> = {
  statuspage: { requests: statusRequests, parse: statusParse },
  "github-releases": { requests: releaseRequests, parse: releaseParse }
};

function providerOf(source: NewsAdapterSource): Provider {
  const p = source.api ? API_PROVIDERS[source.api] : undefined;
  if (!p) throw new NewsParseError("Choose which service this source reads.");
  return p;
}

export const apiAdapter: NewsAdapter = {
  kind: "api",
  requests: (source) => providerOf(source).requests(source),
  parse: (bodies, source, now) => providerOf(source).parse(bodies, source, now)
};

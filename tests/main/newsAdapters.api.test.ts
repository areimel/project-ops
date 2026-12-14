import { describe, expect, it } from "vitest";
import { apiAdapter } from "../../electron/features/news/adapters/api";
import { NewsParseError } from "../../electron/features/news/adapters/types";
import type { NewsAdapterSource } from "../../electron/features/news/adapters/types";

const NOW = Date.UTC(2026, 11, 14);
const src = (api: "statuspage" | "github-releases", url: string): NewsAdapterSource =>
  ({ kind: "api", url, api, itemsAt: "", titleAt: "", linkAt: "", dateAt: "", summaryAt: "" });
const status = src("statuspage", "https://www.githubstatus.com/");

const incidents = JSON.stringify({ incidents: [
  { id: "a1", name: "Degraded Actions", status: "investigating", shortlink: "https://stspg.io/a1", created_at: "2026-12-13T10:00:00Z",
    incident_updates: [{ body: "Newest update" }, { body: "Older update" }] },
  { id: "a2", name: "Slow pushes", status: "resolved", shortlink: "https://stspg.io/a2", created_at: "2026-12-12T10:00:00Z", incident_updates: [] },
  { id: "a3", name: "Post-mortem", status: "postmortem", created_at: "2026-12-11T10:00:00Z" },
  "junk", { id: "a4" }
] });
const maint = JSON.stringify({ scheduled_maintenances: [
  { id: "m1", name: "Database upgrade", status: "scheduled", scheduled_for: "2026-12-20T01:00:00Z", scheduled_until: "2026-12-20T03:00:00Z", created_at: "2026-12-10T00:00:00Z" },
  { id: "m2", name: "Done work", status: "completed", created_at: "2026-12-01T00:00:00Z" }
] });

describe("statuspage", () => {
  it("requests incidents then maintenances from the origin", () => {
    const r = apiAdapter.requests(status);
    expect(r.map((x) => x.url)).toEqual([
      "https://www.githubstatus.com/api/v2/incidents.json", "https://www.githubstatus.com/api/v2/scheduled-maintenances.json"
    ]);
    expect(r[0].headers.Accept).toBe("application/json");
  });

  it("maps incidents to open and resolved items", () => {
    const items = apiAdapter.parse([incidents, "{}"], status, NOW);
    expect(items).toHaveLength(3);
    expect(items[0]).toMatchObject({ guid: "a1", title: "Degraded Actions", url: "https://stspg.io/a1", summary: "Newest update", kind: "incident", state: "open" });
    expect(items[0].publishedAt).toBe(Date.parse("2026-12-13T10:00:00Z"));
    expect(items[1].state).toBe("resolved");
    expect(items[2]).toMatchObject({ state: "resolved", url: null, summary: "" });
  });

  it("maps maintenances and mentions the window", () => {
    const items = apiAdapter.parse([JSON.stringify({ incidents: [] }), maint], status, NOW);
    expect(items[0]).toMatchObject({ kind: "maintenance", state: "open", publishedAt: Date.parse("2026-12-20T01:00:00Z") });
    expect(items[0].summary).toContain("2026-12-20T01:00:00Z");
    expect(items[1]).toMatchObject({ state: "resolved", publishedAt: Date.parse("2026-12-01T00:00:00Z") });
  });

  it("returns the incidents alone when the second body is missing or broken", () => {
    expect(apiAdapter.parse([incidents], status, NOW)).toHaveLength(3);
    expect(apiAdapter.parse([incidents, "<html>"], status, NOW)).toHaveLength(3);
  });

  it("refuses an answer that is not Statuspage", () => {
    for (const body of ["{\"hello\":1}", "not json", "[]"]) {
      expect(() => apiAdapter.parse([body, maint], status, NOW)).toThrow("This does not look like a Statuspage site.");
    }
  });
});

describe("github-releases", () => {
  const gh = (url: string) => src("github-releases", url);

  it("builds one request for good repository addresses", () => {
    for (const u of ["https://github.com/octo/cat", "https://github.com/octo/cat/", "https://github.com/octo/cat/releases"]) {
      const [r, ...rest] = apiAdapter.requests(gh(u));
      expect(rest).toHaveLength(0);
      expect(r.url).toBe("https://api.github.com/repos/octo/cat/releases?per_page=30");
      expect(r.headers["X-GitHub-Api-Version"]).toBe("2022-11-28");
      expect(r.headers["User-Agent"]).toBeTruthy();
    }
  });

  it("refuses other addresses", () => {
    for (const u of ["https://github.com/octo", "https://github.com/", "https://example.com/octo/cat", "https://github.com/octo/cat/issues",
      "https://github.com/-bad/cat", "https://github.com/octo/ca t", "nonsense"]) {
      expect(() => apiAdapter.requests(gh(u)), u).toThrow(NewsParseError);
    }
    expect(() => apiAdapter.requests(gh("https://github.com/octo"))).toThrow("Enter a repository address such as https://github.com/owner/repo.");
  });

  it("skips drafts and marks pre-releases", () => {
    const body = JSON.stringify([
      { id: 1, name: "One", tag_name: "v1", html_url: "https://github.com/o/c/releases/tag/v1", body: "Notes", published_at: "2026-12-01T00:00:00Z" },
      { id: 2, name: "", tag_name: "v2-rc", prerelease: true, html_url: "https://github.com/o/c/releases/tag/v2-rc" },
      { id: 3, name: "Draft", draft: true }, 5, null
    ]);
    const items = apiAdapter.parse([body], gh("https://github.com/o/c"), NOW);
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({ guid: "1", title: "One", summary: "Notes", kind: "release", state: null });
    expect(items[0].publishedAt).toBe(Date.parse("2026-12-01T00:00:00Z"));
    expect(items[1]).toMatchObject({ title: "v2-rc (pre-release)", publishedAt: null });
  });

  it("turns GitHub's error object into a sentence", () => {
    const s = gh("https://github.com/o/c");
    expect(() => apiAdapter.parse([JSON.stringify({ message: "Not Found" })], s, NOW)).toThrow(/did not find/);
    expect(() => apiAdapter.parse([JSON.stringify({ message: "API rate limit exceeded" })], s, NOW)).toThrow(/limiting/);
    expect(() => apiAdapter.parse(["<html>"], s, NOW)).toThrow(NewsParseError);
  });
});

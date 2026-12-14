import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { NEWS_PRESETS, findPreset } from "../../shared/news/presets";
import { healNewsSource, healNewsUrl, presetFields, type NewsPreset } from "../../shared/news/sources";

const DIR = join(__dirname, "..", "fixtures", "news");

/** The fixture name for a request url: host and path, "/" as "_", no trailing "_", no query. */
function fixtureName(url: string): string {
  const u = new URL(url);
  return `${u.hostname}${u.pathname}`.replace(/\//g, "_").replace(/_+$/, "");
}

/** The requests a preset makes (mirrors the adapters). */
function requests(p: NewsPreset): string[] {
  if (p.kind === "rss") return [p.url];
  if (p.kind === "api" && p.api === "statuspage") {
    const origin = new URL(p.url).origin;
    return [`${origin}/api/v2/incidents.json`, `${origin}/api/v2/scheduled-maintenances.json`];
  }
  if (p.kind === "api" && p.api === "github-releases") {
    const [owner, repo] = new URL(p.url).pathname.split("/").filter(Boolean);
    return [`https://api.github.com/repos/${owner}/${repo}/releases?per_page=30`];
  }
  return [];
}

describe("news presets", () => {
  it("has a catalogue", () => {
    expect(NEWS_PRESETS.length).toBeGreaterThanOrEqual(12);
  });

  it("ids are unique and kebab-case", () => {
    const ids = NEWS_PRESETS.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });

  it("finds a preset by id", () => {
    expect(findPreset("github-status")?.name).toBe("GitHub status");
    expect(findPreset("nope")).toBeNull();
  });

  it.each(NEWS_PRESETS.map((p) => [p.id, p] as const))("%s is a sound source", (_id, p) => {
    expect(healNewsUrl(p.url)).toBe(p.url);
    expect(healNewsSource(presetFields(p))).toEqual(presetFields(p));
    expect(p.about).not.toBe("");
    expect(p.api !== "").toBe(p.kind === "api");
    expect(requests(p).length).toBeGreaterThan(0);
  });

  it("has a fixture for every request", () => {
    const missing = NEWS_PRESETS.flatMap(requests).map(fixtureName).filter((n) => !existsSync(join(DIR, n)));
    expect(missing).toEqual([]);
  });
});

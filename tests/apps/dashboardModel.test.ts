import { describe, expect, it } from "vitest";
import { pinnedTiles, recentTiles } from "../../renderer/apps/dashboard/dashboardModel";
import type { ProjectView } from "../../shared/projects/view";

let n = 0;
function project(o: Partial<ProjectView> = {}): ProjectView {
  n += 1;
  return {
    id: String(n).padStart(16, "0"), createdAt: n, updatedAt: n, serialNo: 1, serial: "XX-0001", name: `Project ${n}`, description: null,
    category: "", tags: [], status: "active", pinned: false, missing: false, origin: "scan", links: {} as ProjectView["links"], site: { client: "", hosting: "", launchDate: null, services: [], notes: "" },
    folder: `~/code/p${n}`, branch: null, lastCommitAt: null, commitDays: [], dirty: null, stack: [], scannedAt: null, lastOpenedAt: null,
    overrides: { name: null, description: null, links: {} as ProjectView["links"] },
    detected: { name: `Project ${n}`, description: null, repo: null },
    ...o,
  };
}
const names = (list: { name: string }[]) => list.map((x) => x.name);

describe("tiles", () => {
  it("pinned: every pinned project by name, missing ones included", () => {
    const ps = [project({ name: "zeta", pinned: true }), project({ name: "Alpha", pinned: true, missing: true }), project({ name: "beta" })];
    expect(names(pinnedTiles(ps))).toEqual(["Alpha", "zeta"]);
  });

  it("recent: newest open first, without never-opened, pinned or missing projects, capped", () => {
    const ps = [
      project({ name: "old", lastOpenedAt: 10 }), project({ name: "new", lastOpenedAt: 30 }), project({ name: "never" }),
      project({ name: "pinned", lastOpenedAt: 40, pinned: true }), project({ name: "gone", lastOpenedAt: 50, missing: true }),
      project({ name: "mid", lastOpenedAt: 20 }),
    ];
    expect(names(recentTiles(ps))).toEqual(["new", "mid", "old"]);
    expect(names(recentTiles(ps, 2))).toEqual(["new", "mid"]);
    expect(recentTiles([])).toEqual([]);
  });
});

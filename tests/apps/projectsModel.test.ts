import { describe, expect, it } from "vitest";
import {
  allCategories, allHosting, allServices, allTags, clearFilters, defaultFilters, facets, filterProjects, isFiltered, matchesQuery,
  relativeTime, SORT_OPTIONS, sortProjects, toggle, UNCATEGORISED, type ProjectFilters,
  pinnedTiles, unpinnedProjects, emptyGridText,
} from "../../renderer/apps/projects/projectsModel";
import type { ProjectView } from "../../shared/projects/view";

let n = 0;
function project(o: Partial<ProjectView> = {}): ProjectView {
  n += 1;
  return {
    id: String(n).padStart(16, "0"), createdAt: n, updatedAt: n, serialNo: n, serial: `XX-${String(n).padStart(4, "0")}`, name: `Project ${n}`, description: null,
    category: "", tags: [], status: "active", pinned: false, missing: false, origin: "scan", links: {} as ProjectView["links"], site: { client: "", hosting: "", launchDate: null, services: [], notes: "" },
    folder: `~/code/p${n}`, branch: null, lastCommitAt: null, commitDays: [], dirty: null, stack: [], scannedAt: null, lastOpenedAt: null,
    overrides: { name: null, description: null, links: {} as ProjectView["links"] },
    detected: { name: `Project ${n}`, description: null, repo: null },
    ...o,
  };
}
const f = (o: Partial<ProjectFilters> = {}): ProjectFilters => ({ ...defaultFilters(), ...o });
const names = (ps: ProjectView[]) => ps.map((p) => p.name);

describe("defaults", () => {
  it("hides archived and is not 'filtered'", () => {
    expect(defaultFilters()).toEqual({ query: "", category: null, tags: [], excludeTags: [], statuses: ["active", "paused"], stack: [] });
    expect(isFiltered(defaultFilters())).toBe(false);
    expect(isFiltered(f({ statuses: ["paused", "active"] }))).toBe(false);
    expect(clearFilters()).toEqual(defaultFilters());
    expect(SORT_OPTIONS.map((o) => o.value)).toEqual(["name", "lastCommit", "added", "updated"]);
  });
  it("detects any change", () => {
    for (const o of [{ query: "x" }, { category: "Work" }, { tags: ["a"] }, { excludeTags: ["a"] }, { stack: ["node"] }, { statuses: [] }, { statuses: ["archived" as const] }]) {
      expect(isFiltered(f(o))).toBe(true);
    }
  });
  it("hides archived projects by default and shows them when selected or all", () => {
    const ps = [project({ name: "A" }), project({ name: "B", status: "archived" }), project({ name: "C", status: "paused" })];
    expect(names(filterProjects(ps, defaultFilters()))).toEqual(["A", "C"]);
    expect(names(filterProjects(ps, f({ statuses: ["archived"] })))).toEqual(["B"]);
    expect(filterProjects(ps, f({ statuses: [] }))).toHaveLength(3);
  });
});

describe("query", () => {
  const p = project({ name: "Café Tool", description: "Terminal helper", category: "Work", tags: ["CLI"], stack: ["rust"], branch: "feature/x", folder: "~/code/zeta" });
  it("matches every word across any field, case and accent insensitive", () => {
    expect(matchesQuery(p, "")).toBe(true);
    expect(matchesQuery(p, "cafe")).toBe(true);
    expect(matchesQuery(p, "TERMINAL work")).toBe(true);
    expect(matchesQuery(p, "cli rust feature zeta")).toBe(true);
    expect(matchesQuery(p, "cafe missing")).toBe(false);
  });
  it("is part of filtering", () => {
    const other = project({ name: "Other" });
    expect(filterProjects([p, other], f({ query: "terminal" }))).toEqual([p]);
  });
  it("matches the site's client, hosting and services, but not its notes", () => {
    const s = project({
      name: "Shop",
      site: { client: "Acme Bakery", hosting: "Netlify", launchDate: null, services: ["SEO audit", "Email"], notes: "call Tuesdays about the wholesale page" },
    });
    expect(matchesQuery(s, "acme")).toBe(true);
    expect(matchesQuery(s, "netlify")).toBe(true);
    expect(matchesQuery(s, "seo")).toBe(true);
    expect(matchesQuery(s, "EMAIL netlify")).toBe(true);
    expect(matchesQuery(s, "wholesale")).toBe(false);
    expect(matchesQuery(s, "tuesdays")).toBe(false);
  });
});

describe("filters", () => {
  const a = project({ name: "A", category: "Work", tags: ["CLI", "TUI"], stack: ["rust"] });
  const b = project({ name: "B", category: "work", tags: ["cli"], stack: ["node"] });
  const c = project({ name: "C", category: "", tags: ["web"], stack: ["node", "react"] });
  const all = [a, b, c];
  it("category is exact and case-insensitive; uncategorised is a bucket", () => {
    expect(names(filterProjects(all, f({ category: "WORK" })))).toEqual(["A", "B"]);
    expect(names(filterProjects(all, f({ category: UNCATEGORISED })))).toEqual(["C"]);
    expect(filterProjects(all, f({ category: "Wor" }))).toEqual([]);
  });
  it("tags require all selected, case-insensitively", () => {
    expect(names(filterProjects(all, f({ tags: ["cli"] })))).toEqual(["A", "B"]);
    expect(names(filterProjects(all, f({ tags: ["CLI", "tui"] })))).toEqual(["A"]);
  });
  it("Work + terminal app + CLI but not TUI", () => {
    const x = project({ name: "X", category: "Work", tags: ["terminal app", "CLI"] });
    const y = project({ name: "Y", category: "Work", tags: ["terminal app", "CLI", "TUI"] });
    const z = project({ name: "Z", category: "Home", tags: ["terminal app", "CLI"] });
    expect(names(filterProjects([x, y, z], f({ category: "Work", tags: ["terminal app", "cli"] })))).toEqual(["X", "Y"]);
    expect(names(filterProjects([x, y, z], f({ category: "Work", tags: ["terminal app", "cli"], excludeTags: ["tui"] })))).toEqual(["X"]);
  });
  it("excluded tags drop any project carrying one, case-insensitively", () => {
    expect(names(filterProjects(all, f({ excludeTags: ["TUI"] })))).toEqual(["B", "C"]);
    expect(names(filterProjects(all, f({ excludeTags: ["tui", "web"] })))).toEqual(["B"]);
  });
  it("stack matches any selected id", () => {
    expect(names(filterProjects(all, f({ stack: ["rust", "react"] })))).toEqual(["A", "C"]);
  });
  it("combines with AND", () => {
    expect(names(filterProjects(all, f({ category: "work", stack: ["node"], tags: ["cli"] })))).toEqual(["B"]);
  });
});

describe("pinnedTiles", () => {
  it("is every pinned project by name, missing and archived ones included", () => {
    const ps = [
      project({ name: "zeta", pinned: true }), project({ name: "Alpha", pinned: true, missing: true }),
      project({ name: "mid", pinned: true, status: "archived" }), project({ name: "beta" }),
    ];
    expect(names(pinnedTiles(ps))).toEqual(["Alpha", "mid", "zeta"]);
  });
});

describe("unpinnedProjects", () => {
  it("keeps the unpinned ones in order", () => {
    const ps = [project({ name: "b" }), project({ name: "x", pinned: true }), project({ name: "a" })];
    expect(names(unpinnedProjects(ps))).toEqual(["b", "a"]);
  });
});

describe("emptyGridText", () => {
  const ps = [
    project({ name: "atlas", pinned: true }), project({ name: "atlas two", pinned: true }),
    project({ name: "solo", pinned: true }), project({ name: "other" }),
  ];
  it("says where the matching pinned projects are", () => {
    expect(emptyGridText(ps, f({ query: "solo" }))).toEqual({ title: "No other projects match", body: "1 pinned project matches. It is in the Pinned row above." });
    expect(emptyGridText(ps, f({ query: "atlas" })).body).toBe("2 pinned projects match. They are in the Pinned row above.");
  });
  it("keeps the plain text when no pinned project matches", () => {
    expect(emptyGridText(ps, f({ query: "nothing" }))).toEqual({ title: "No projects match", body: "Nothing fits the search and filters you have set." });
  });
});

describe("sortProjects", () => {
  it("name: numeric, base sensitivity, stable on ties by id", () => {
    const ps = [project({ name: "item 10" }), project({ name: "Item 2" }), project({ name: "item 2" })];
    const out = sortProjects(ps, "name");
    expect(names(out)).toEqual(["Item 2", "item 2", "item 10"]);
    expect(out[0].id < out[1].id).toBe(true);
  });
  it("ignores pinning and returns a new array", () => {
    const ps = [project({ name: "Z", pinned: true }), project({ name: "A" })];
    expect(names(sortProjects(ps, "name"))).toEqual(["A", "Z"]);
    expect(names(ps)).toEqual(["Z", "A"]);
  });
  it("lastCommit newest first with null last", () => {
    const ps = [project({ name: "N" }), project({ name: "Old", lastCommitAt: 1 }), project({ name: "New", lastCommitAt: 5 }), project({ name: "M" })];
    expect(names(sortProjects(ps, "lastCommit"))).toEqual(["New", "Old", "M", "N"]);
  });
  it("added and updated newest first", () => {
    const ps = [project({ name: "A", createdAt: 1, updatedAt: 9 }), project({ name: "B", createdAt: 5, updatedAt: 2 })];
    expect(names(sortProjects(ps, "added"))).toEqual(["B", "A"]);
    expect(names(sortProjects(ps, "updated"))).toEqual(["A", "B"]);
  });
});

describe("facets", () => {
  const ps = [
    project({ name: "A", category: "Work", tags: ["CLI", "TUI"], stack: ["rust"] }),
    project({ name: "B", category: "work", tags: ["cli"], stack: ["node"] }),
    project({ name: "C", category: "", tags: ["web"], stack: ["node"] }),
    project({ name: "D", category: "Home", tags: ["cli"], status: "archived" }),
  ];
  const get = (list: { value: string; count: number }[], v: string) => list.find((x) => x.value === v);
  it("counts with default filters, merging case and keeping first spelling", () => {
    const r = facets(ps, defaultFilters());
    expect(r.total).toBe(3);
    expect(r.categories.map((c) => [c.label, c.count])).toEqual([["Work", 2], ["Uncategorised", 1]]);
    expect(get(r.categories, UNCATEGORISED)?.count).toBe(1);
    expect(r.tags.map((t) => [t.label, t.count])).toEqual([["CLI", 2], ["TUI", 1], ["web", 1]]);
    expect(r.statuses.map((s) => [s.value, s.count, s.selected])).toEqual([["active", 3, true], ["paused", 0, true], ["archived", 1, false]]);
  });
  it("ignores its own group but respects the others", () => {
    const r = facets(ps, f({ category: "Work", tags: ["tui"] }));
    expect(r.total).toBe(1);
    // categories ignore the category filter but apply tags=tui
    expect(r.categories.map((c) => [c.label, c.count, c.selected])).toEqual([["Work", 1, true]]);
    // tags count the result as it stands: only A passes, and it carries CLI and TUI
    expect(get(r.tags, "CLI")?.count).toBe(1);
    expect(get(r.tags, "TUI")).toMatchObject({ count: 1, selected: true });
    expect(get(r.tags, "web")).toBeUndefined();
  });
  it("keeps selected values at zero", () => {
    const r = facets(ps, f({ tags: ["web", "tui"] }));
    expect(r.total).toBe(0);
    expect(get(r.tags, "TUI")).toMatchObject({ count: 0, selected: true });
    const r2 = facets(ps, f({ category: "Nowhere", stack: ["go"] }));
    expect(get(r2.categories, "Nowhere")).toMatchObject({ count: 0, selected: true });
    expect(get(r2.stack, "go")).toMatchObject({ count: 0, selected: true });
  });
  it("counts an unselected tag as the result size if it were included (AND)", () => {
    const q = [project({ name: "P1", tags: ["a", "b"] }), project({ name: "P2", tags: ["b"] }), project({ name: "P3", tags: ["c"] })];
    const none = facets(q, defaultFilters());
    expect(none.tags.map((t) => [t.value, t.count])).toEqual([["b", 2], ["a", 1], ["c", 1]]);
    const a = facets(q, f({ tags: ["a"] }));
    expect(a.total).toBe(1);
    expect(a.tags.map((t) => [t.value, t.count, t.selected])).toEqual([["a", 1, true], ["b", 1, false]]); // c: clicking it gives 0, so hidden
    const b = facets(q, f({ tags: ["b"] }));
    expect(get(b.tags, "a")?.count).toBe(1); // P1 only
    expect(get(b.tags, "b")?.count).toBe(2); // included: the whole result
    expect(get(b.tags, "c")).toBeUndefined();
  });
  it("shows an excluded tag's count as the projects its exclusion hides", () => {
    const q = [project({ tags: ["a", "b"] }), project({ tags: ["b"] }), project({ tags: ["c"] })];
    const r = facets(q, f({ excludeTags: ["b"] }));
    expect(r.total).toBe(1);
    expect(get(r.tags, "b")).toMatchObject({ count: 2, excluded: true });
    expect(get(r.tags, "a")).toBeUndefined(); // carried only by a hidden project
    expect(get(r.tags, "c")?.count).toBe(1);
  });
  it("marks excluded tags and counts them as if included, while other groups apply the exclusion", () => {
    const r = facets(ps, f({ excludeTags: ["tui"] }));
    expect(r.total).toBe(2);
    expect(get(r.tags, "TUI")).toMatchObject({ count: 1, selected: false, excluded: true });
    expect(get(r.tags, "CLI")).toMatchObject({ count: 1, selected: false });
    expect(r.tags.find((t) => t.value === "CLI")?.excluded).toBeUndefined();
    expect(get(r.stack, "rust")).toBeUndefined(); // A (rust) carries TUI
    const zero = facets(ps, f({ excludeTags: ["gone"] }));
    expect(get(zero.tags, "gone")).toMatchObject({ count: 0, excluded: true });
  });
  it("respects the query in every group", () => {
    const r = facets(ps, f({ query: "web" }));
    expect(r.tags.map((t) => t.value)).toEqual(["web"]);
  });
  it("sorts by count then label", () => {
    const r = facets(ps, defaultFilters());
    expect(r.stack.map((s) => s.value)).toEqual(["node", "rust"]);
  });
});

describe("autocomplete lists", () => {
  it("returns distinct first-seen spellings, sorted", () => {
    const ps = [project({ category: "work", tags: ["b", "A"] }), project({ category: "Work", tags: ["a", "C"] }), project({ category: "" })];
    expect(allTags(ps)).toEqual(["A", "b", "C"]);
    expect(allCategories(ps)).toEqual(["work"]);
  });
  it("lists hosting and services distinct, trimmed and without empties", () => {
    const site = (hosting: string, services: string[]) => ({ client: "", hosting, launchDate: null, services, notes: "" });
    const ps = [
      project({ site: site(" Netlify ", ["SEO", "Email"]) }),
      project({ site: site("netlify", ["email", ""]) }),
      project({ site: site("", ["Analytics"]) }),
    ];
    expect(allHosting(ps)).toEqual(["Netlify"]);
    expect(allServices(ps)).toEqual(["Analytics", "Email", "SEO"]);
    expect(allHosting([])).toEqual([]);
    expect(allServices([project()])).toEqual([]);
  });
});

describe("toggle", () => {
  it("adds and removes case-insensitively without mutating", () => {
    const l = ["CLI"];
    expect(toggle(l, "tui")).toEqual(["CLI", "tui"]);
    expect(toggle(l, "cli")).toEqual([]);
    expect(l).toEqual(["CLI"]);
  });
});

describe("relativeTime", () => {
  const now = 1_000 * 86_400_000;
  const ago = (days: number) => relativeTime(now - days * 86_400_000, now);
  it("covers the boundaries", () => {
    expect(relativeTime(null, now)).toBe("never");
    expect(relativeTime(now + 5000, now)).toBe("today");
    expect(ago(0)).toBe("today");
    expect(ago(1)).toBe("yesterday");
    expect(ago(3)).toBe("3 days ago");
    expect(ago(6)).toBe("6 days ago");
    expect(ago(7)).toBe("1 week ago");
    expect(ago(14)).toBe("2 weeks ago");
    expect(ago(29)).toBe("4 weeks ago");
    expect(ago(30)).toBe("1 month ago");
    expect(ago(150)).toBe("5 months ago");
    expect(ago(364)).toBe("12 months ago");
    expect(ago(365)).toBe("1 year ago");
    expect(ago(800)).toBe("2 years ago");
  });
});

describe("serial search", () => {
  const p = project({ name: "Atlas", serialNo: 23, serial: "DT-0023" });
  it("matches the serial, any case, and the bare number", () => {
    for (const q of ["DT-0023", "dt-0023", "0023"]) expect(matchesQuery(p, q), q).toBe(true);
  });
  it("does not match another number", () => {
    expect(matchesQuery(p, "0024")).toBe(false);
  });
});

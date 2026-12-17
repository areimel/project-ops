import { describe, expect, it } from "vitest";
import {
  statusLine, attentionIcon,  STALE_DAYS, UNSORTED_FILTER, attentionItems, breakdown, breakdownFilter, calendarDayText, commitCalendar, lastScanAt, latestEvents,
  launchSchedule, statusCounts, taskAttention, updateAttention, withTaskAttention,
} from "../../renderer/apps/dashboard/intelModel";
import type { AttentionItem, AttentionKind, Launch } from "../../renderer/apps/dashboard/intelModel";
import { UNCATEGORISED, defaultFilters } from "../../renderer/apps/projects/projectsModel";
import { localDayKey } from "../../shared/projects/record";
import type { ProjectView } from "../../shared/projects/view";
import { IDLE_UPDATE, type UpdateState } from "../../shared/update";

let n = 0;
function project(o: Partial<ProjectView> = {}): ProjectView {
  n += 1;
  return {
    id: String(n).padStart(16, "0"), createdAt: n, updatedAt: n, serialNo: 1, serial: "XX-0001", name: `Project ${n}`, description: null,
    category: "Work", tags: ["t"], status: "active", pinned: false, missing: false, origin: "scan", links: {} as ProjectView["links"], site: { client: "", hosting: "", launchDate: null, services: [], notes: "" },
    folder: `~/code/p${n}`, branch: null, lastCommitAt: null, commitDays: [], dirty: null, stack: [], scannedAt: null, lastOpenedAt: null,
    overrides: { name: null, description: null, links: {} as ProjectView["links"] },
    detected: { name: `Project ${n}`, description: null, repo: null },
    ...o,
  };
}
const DAY = 86_400_000;
const NOW = Date.UTC(2026, 10, 26, 15, 0, 0);
const ago = (d: number) => NOW - d * DAY;
const names = (l: { name: string }[]) => l.map((x) => x.name);

describe("statusCounts and lastScanAt", () => {
  it("counts statuses, dirty (not missing) and missing", () => {
    const ps = [
      project({ dirty: true }), project({ dirty: true, missing: true }), project({ status: "paused", dirty: false }),
      project({ status: "archived", missing: true }),
    ];
    expect(statusCounts(ps)).toEqual({ total: 4, active: 2, paused: 1, archived: 1, dirty: 1, missing: 2 });
    expect(statusCounts([])).toEqual({ total: 0, active: 0, paused: 0, archived: 0, dirty: 0, missing: 0 });
  });
  it("lastScanAt is the latest scannedAt or null", () => {
    expect(lastScanAt([project(), project({ scannedAt: 5 }), project({ scannedAt: 9 })])).toBe(9);
    expect(lastScanAt([project()])).toBeNull();
    expect(lastScanAt([])).toBeNull();
  });
});

describe("attentionItems", () => {
  it("orders missing, dirty, stale (oldest first), then one unsorted row", () => {
    const ps = [
      project({ name: "s-new", lastCommitAt: ago(35) }), project({ name: "s-old", lastCommitAt: ago(90) }),
      project({ name: "d-b", dirty: true, branch: "main" }), project({ name: "d-a", dirty: true }),
      project({ name: "m-b", missing: true }), project({ name: "m-a", missing: true }),
      project({ name: "u1", category: "", tags: [] }), project({ name: "u2", category: " ", tags: [] }),
    ];
    const items = attentionItems(ps, NOW);
    expect(names(items)).toEqual(["m-a", "m-b", "d-a", "d-b", "s-old", "s-new", "Unsorted"]);
    expect(items.map((i) => i.kind)).toEqual(["missing", "missing", "dirty", "dirty", "stale", "stale", "unsorted"]);
    expect(items[0].tone).toBe("danger");
    expect(items[4].detail).toBe("No commit in 90 days");
    expect(items[3].detail).toBe("Uncommitted changes on main");
    expect(items[6]).toMatchObject({ projectId: null, detail: "2 projects have no category" });
  });
  it("stale needs active, present and older than the limit", () => {
    expect(STALE_DAYS).toBe(30);
    const ps = [
      project({ name: "edge", lastCommitAt: ago(30) }), project({ name: "paused", status: "paused", lastCommitAt: ago(80) }),
      project({ name: "gone", missing: true, lastCommitAt: ago(80) }), project({ name: "never" }),
    ];
    expect(attentionItems(ps, NOW).map((i) => i.kind)).toEqual(["missing"]);
    expect(attentionItems([project({ lastCommitAt: ago(31) })], NOW)[0].detail).toBe("No commit in 31 days");
  });
  it("leaves archived out of dirty, stale and unsorted; singular summary; none when all sorted", () => {
    const ps = [project({ status: "archived", dirty: true, lastCommitAt: ago(99), category: "", tags: [] })];
    expect(attentionItems(ps, NOW)).toEqual([]);
    expect(attentionItems([project({ category: "", tags: [] })], NOW)[0].detail).toBe("1 project has no category");
    // Tags do not matter: the row opens the uncategorised filter, which ignores them.
    expect(attentionItems([project({ category: "", tags: ["x"] })], NOW)[0].kind).toBe("unsorted");
    expect(attentionItems([project({ category: "Work", tags: [] })], NOW)).toEqual([]);
  });
  it("UNSORTED_FILTER selects the uncategorised bucket", () => {
    expect(UNSORTED_FILTER({ ...defaultFilters(), query: "x", tags: ["a"] })).toEqual({ ...defaultFilters(), category: UNCATEGORISED });
  });
});

describe("commitCalendar", () => {
  const today = localDayKey(NOW);
  const back = (days: number) => { const d = new Date(NOW); return localDayKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() - days).getTime()); };

  it("has one entry per day ending today, oldest first, zero-filled", () => {
    const c = commitCalendar([], NOW);
    expect(c.days).toHaveLength(365);
    expect(c.days.at(-1)).toEqual({ date: today, count: 0, level: 0 });
    expect(c.days[0].date).toBe(back(364));
    expect(new Set(c.days.map((x) => x.date)).size).toBe(365);
    expect(c).toMatchObject({ total: 0, activeDays: 0, busiest: 0 });
  });
  it("sums projects, missing ones too, and ignores days outside the range", () => {
    const ps = [
      project({ commitDays: [[back(400), 9], [back(2), 3], [today, 1]] }),
      project({ missing: true, commitDays: [[back(2), 5]] }),
      project({ commitDays: [["2999-01-01", 7]] }),
    ];
    const c = commitCalendar(ps, NOW);
    expect(c.days.find((x) => x.date === back(2))?.count).toBe(8);
    expect(c).toMatchObject({ total: 9, activeDays: 2, busiest: 8 });
  });
  it("scales levels to the busiest day", () => {
    const c = commitCalendar([project({ commitDays: [[back(3), 1], [back(2), 4], [back(1), 6], [today, 8]] })], NOW);
    expect(c.days.slice(-4).map((x) => x.level)).toEqual([1, 2, 3, 4]);
  });
  it("takes a day count", () => expect(commitCalendar([], NOW, 7).days).toHaveLength(7));
  it("words a day", () => {
    expect(calendarDayText({ date: "2026-11-02", count: 0 })).toBe("No commits on 2026-11-02");
    expect(calendarDayText({ date: "2026-11-02", count: 1 })).toBe("1 commit on 2026-11-02");
    expect(calendarDayText({ date: "2026-11-02", count: 3 })).toBe("3 commits on 2026-11-02");
  });
});

describe("latestEvents", () => {
  it("combines commit, opened and edited, newest first, capped", () => {
    const a = project({ name: "a", updatedAt: ago(10), lastCommitAt: ago(1), lastOpenedAt: ago(5) });
    const b = project({ name: "b", updatedAt: ago(2) });
    const ev = latestEvents([a, b], NOW);
    expect(ev.map((e) => `${e.name}:${e.kind}`)).toEqual(["a:commit", "b:edited", "a:opened", "a:edited"]);
    expect(ev[0]).toEqual({ projectId: a.id, name: "a", kind: "commit", at: ago(1) });
    expect(latestEvents([a, b], NOW, 2)).toHaveLength(2);
    expect(latestEvents([], NOW)).toEqual([]);
  });
  it("ignores future times", () => {
    expect(latestEvents([project({ updatedAt: NOW + 5, lastCommitAt: ago(1) })], NOW).map((e) => e.kind)).toEqual(["commit"]);
  });
});

describe("launchSchedule", () => {
  const withLaunch = (name: string, launchDate: string | null, o: Partial<ProjectView> = {}) =>
    project({ name, site: { client: "", hosting: "", launchDate, services: [], notes: "" }, ...o });
  it("splits upcoming (soonest first) and recent (newest first, 90 days), skipping missing and bad dates", () => {
    const ps = [
      withLaunch("today", "2026-11-26"), withLaunch("soon", "2026-12-01"), withLaunch("later", "2027-03-01"),
      withLaunch("yest", "2026-11-25"), withLaunch("old", "2026-09-01"), withLaunch("ancient", "2026-01-01"),
      withLaunch("gone", "2026-12-02", { missing: true }), withLaunch("bad", "2026-13-45"), withLaunch("none", null),
    ];
    const { upcoming, recent } = launchSchedule(ps, NOW);
    expect(upcoming.map((l) => [l.name, l.days])).toEqual([["today", 0], ["soon", 5], ["later", 95]]);
    expect(upcoming[1]).toMatchObject({ date: "2026-12-01" });
    expect(recent.map((l) => [l.name, l.days])).toEqual([["yest", -1], ["old", -86]]);
  });
  it("counts days from UTC midnight, not the time of day", () => {
    const late = Date.UTC(2026, 10, 26, 23, 59);
    expect(launchSchedule([withLaunch("x", "2026-11-27")], late).upcoming[0].days).toBe(1);
  });
});

describe("breakdown", () => {
  it("counts stacks with card labels, skips archived, sorts by count then label", () => {
    const ps = [
      project({ stack: ["react", "typescript"] }), project({ stack: ["react"] }), project({ stack: ["go", "zzz"] }),
      project({ stack: ["react"], status: "archived" }),
    ];
    expect(breakdown(ps, "stack")).toEqual([
      { id: "react", label: "React", count: 2 }, { id: "go", label: "Go", count: 1 },
      { id: "typescript", label: "TypeScript", count: 1 }, { id: "zzz", label: "zzz", count: 1 },
    ]);
  });
  it("folds the tail into Other", () => {
    const ps = ["a", "b", "c", "d"].flatMap((c, i) => Array.from({ length: 4 - i }, () => project({ category: c })));
    expect(breakdown(ps, "category", 2)).toEqual([
      { id: "a", label: "a", count: 4 }, { id: "b", label: "b", count: 3 }, { id: "", label: "Other", count: 3 },
    ]);
    expect(breakdown(ps, "category", 4)).toHaveLength(4);
  });
  it("categories: empty is Uncategorised, case-only differences merge", () => {
    const ps = [project({ category: "" }), project({ category: "Client" }), project({ category: "client" }), project({ category: "Client" })];
    expect(breakdown(ps, "category")).toEqual([
      { id: "Client", label: "Client", count: 3 }, { id: UNCATEGORISED, label: "Uncategorised", count: 1 },
    ]);
  });
  it("breakdownFilter gives stored-filter updates, null for Other", () => {
    const f = { ...defaultFilters(), query: "q" };
    expect(breakdownFilter("stack", "react")!(f)).toEqual({ ...defaultFilters(), stack: ["react"] });
    expect(breakdownFilter("category", "Client")!(f)).toEqual({ ...defaultFilters(), category: "Client" });
    expect(breakdownFilter("category", UNCATEGORISED)!(f)).toEqual({ ...defaultFilters(), category: UNCATEGORISED });
    expect(breakdownFilter("stack", "")).toBeNull();
  });
});

describe("statusLine", () => {
  const item = (kind: AttentionKind): AttentionItem => ({ kind, projectId: kind === "unsorted" ? null : "x", name: "n", detail: "", tone: "muted" });
  const launch = (days: number): Launch => ({ projectId: "a", name: "Atlas site", date: "2026-12-05", days });

  it("is clear with nothing, or with only the unsorted row", () => {
    expect(statusLine([], [])).toEqual({ clear: true, text: "All clear: no project needs attention" });
    expect(statusLine([item("unsorted")], []).clear).toBe(true);
  });

  it("counts flagged projects by kind, in order", () => {
    const r = statusLine([item("missing"), item("dirty"), item("dirty"), item("stale"), item("unsorted")], []);
    expect(r).toEqual({ clear: false, text: "4 projects need attention: 1 missing, 2 uncommitted, 1 stale" });
    expect(statusLine([item("dirty")], []).text).toBe("1 project needs attention: 1 uncommitted");
  });

  it("adds the next launch", () => {
    expect(statusLine([], [launch(9), launch(20)]).text).toBe("All clear: no project needs attention. Next launch: Atlas site in 9 days");
    expect(statusLine([], [launch(0)]).text).toBe("All clear: no project needs attention. Atlas site launches today");
  });
});

describe("review fixes", () => {
  it("statusCounts leaves archived projects out of uncommitted, as the attention list does", () => {
    expect(statusCounts([project({ status: "archived", dirty: true }), project({ dirty: true })]).dirty).toBe(1);
  });

  it("launchSchedule counts days from the local calendar date", () => {
    const d = new Date(NOW);
    const local = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const s = launchSchedule([project({ site: { client: "", hosting: "", launchDate: local, services: [], notes: "" } })], NOW);
    expect(s.upcoming[0]?.days).toBe(0);
  });
});

describe("taskAttention", () => {
  it("is empty with no overdue tasks", () => {
    expect(taskAttention({ overdue: 0 })).toEqual([]);
  });
  it("gives one danger row, singular and plural", () => {
    expect(taskAttention({ overdue: 1 })).toEqual([{ kind: "tasks", projectId: null, name: "Tasks", detail: "1 task overdue", tone: "danger" }]);
    expect(taskAttention({ overdue: 3 })[0].detail).toBe("3 tasks overdue");
  });
  it("does not change the status line", () => {
    const rows = taskAttention({ overdue: 2 });
    expect(statusLine(rows, [])).toEqual(statusLine([], []));
    expect(statusLine([...rows, { ...rows[0], kind: "dirty" }], []).text).toBe("1 project needs attention: 1 uncommitted");
  });
});

describe("withTaskAttention", () => {
  const row = (kind: AttentionKind, tone: AttentionItem["tone"]): AttentionItem => ({ kind, projectId: null, name: kind, detail: "", tone });
  const tasks = taskAttention({ overdue: 1 });
  it("puts the task row after the danger rows and before the rest", () => {
    const items = [row("missing", "danger"), row("dirty", "accent"), row("unsorted", "muted")];
    expect(withTaskAttention(items, tasks).map((i) => i.kind)).toEqual(["missing", "tasks", "dirty", "unsorted"]);
  });
  it("leads when nothing is in danger and trails when everything is", () => {
    expect(withTaskAttention([row("unsorted", "muted")], tasks).map((i) => i.kind)).toEqual(["tasks", "unsorted"]);
    expect(withTaskAttention([row("missing", "danger")], tasks).map((i) => i.kind)).toEqual(["missing", "tasks"]);
  });
  it("changes nothing without task rows", () => {
    expect(withTaskAttention([row("dirty", "accent")], [])).toEqual([row("dirty", "accent")]);
  });
});

describe("attentionIcon", () => {
  it("picks a mark by kind", () => {
    const icons = { missing: "folder-x", dirty: "git-commit", stale: "hourglass", unsorted: "label", tasks: "calendar-alert", usage: "speed-fast", news: "siren" };
    for (const [kind, icon] of Object.entries(icons)) expect(attentionIcon({ kind: kind as AttentionKind })).toBe(icon);
  });
});

describe("updateAttention", () => {
  const release = { version: "0.2.0", date: null, notes: "" };
  const state = (over: Partial<UpdateState> = {}): UpdateState =>
    ({ ...IDLE_UPDATE, current: "0.1.0", enabled: true, phase: "available", release, canInstall: true, ...over });

  it("gives one accent row for a release the page points at", () => {
    expect(updateAttention(state(), "")).toEqual([
      { kind: "update", projectId: null, name: "Project Ops 0.2.0", detail: "Update available", tone: "accent" },
    ]);
    expect(updateAttention(state({ phase: "ready" }), "")[0].detail).toBe("Ready to install");
    expect(updateAttention(state({ phase: "downloading" }), "")[0].detail).toBe("Downloading the update");
    expect(attentionIcon({ kind: "update" })).toBe("package");
  });

  it("gives none for a skipped release, a dev build or no release", () => {
    expect(updateAttention(state(), "0.2.0")).toEqual([]);
    expect(updateAttention(state({ enabled: false }), "")).toEqual([]);
    expect(updateAttention(state({ phase: "current", release: null }), "")).toEqual([]);
  });

  it("goes after the danger rows, and the status line does not count it as a project", () => {
    const danger: AttentionItem = { kind: "missing", projectId: "a", name: "a", detail: "", tone: "danger" };
    const dirty: AttentionItem = { kind: "dirty", projectId: "b", name: "b", detail: "", tone: "accent" };
    const rows = withTaskAttention([danger, dirty], updateAttention(state(), ""));
    expect(rows.map((r) => r.kind)).toEqual(["missing", "update", "dirty"]);
    expect(statusLine(updateAttention(state(), ""), []).clear).toBe(true);
  });
});

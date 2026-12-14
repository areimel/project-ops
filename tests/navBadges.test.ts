import { describe, expect, it } from "vitest";
import { navBadges } from "../renderer/shell/navBadges";
import type { AttentionItem } from "../renderer/apps/dashboard/intelModel";
import type { ProjectView } from "../shared/projects/view";
import type { NewsItemView } from "../shared/news/items";
import type { ServiceView, Meter } from "../shared/usage/services";

const item = (tone: AttentionItem["tone"]): AttentionItem => ({ kind: "missing", projectId: "p", name: "n", detail: "d", tone });
const project = (missing: boolean) => ({ missing }) as ProjectView;
const meter = (used: number, limit: number | null): Meter =>
  ({ key: "k", label: "K", unit: "", period: "none", used, limit, source: "manual", fetchedAt: null }) as Meter;
const service = (...meters: Meter[]) => ({ meters }) as unknown as ServiceView;
const incident = (open: boolean) => ({ kind: "incident", state: open ? "open" : "resolved" }) as NewsItemView;
const none = { open: 0, overdue: 0, dueToday: 0 };
const base = { attention: [], projects: [], tasks: none, services: [], news: [] };

describe("navBadges", () => {
  it("is null for every app when there is nothing to show", () => {
    expect(navBadges(base)).toEqual({ dashboard: null, projects: null, tasks: null, resources: null });
  });

  it("dashboard counts the attention rows with the first row's tone", () => {
    const b = navBadges({ ...base, attention: [item("danger"), item("muted")] });
    expect(b.dashboard).toEqual({ count: 2, tone: "danger", title: "2 need attention" });
    expect(navBadges({ ...base, attention: [item("accent")] }).dashboard)
      .toEqual({ count: 1, tone: "accent", title: "1 needs attention" });
  });

  it("projects counts missing folders as danger", () => {
    const b = navBadges({ ...base, projects: [project(true), project(false), project(true)] });
    expect(b.projects).toEqual({ count: 2, tone: "danger", title: "2 missing folders" });
    expect(navBadges({ ...base, projects: [project(true)] }).projects?.title).toBe("1 missing folder");
    expect(navBadges({ ...base, projects: [project(false)] }).projects).toBeNull();
  });

  it("tasks shows overdue as danger, else open as muted, else nothing", () => {
    expect(navBadges({ ...base, tasks: { open: 5, overdue: 2, dueToday: 0 } }).tasks)
      .toEqual({ count: 2, tone: "danger", title: "2 overdue" });
    expect(navBadges({ ...base, tasks: { open: 3, overdue: 0, dueToday: 1 } }).tasks)
      .toEqual({ count: 3, tone: "muted", title: "3 open" });
    expect(navBadges({ ...base, tasks: none }).tasks).toBeNull();
  });

  it("resources shows over-limit meters as danger, else near-limit as accent", () => {
    const over = navBadges({ ...base, services: [service(meter(12, 10)), service(meter(9, 10))] });
    expect(over.resources).toEqual({ count: 1, tone: "danger", title: "1 over limit" });
    const near = navBadges({ ...base, services: [service(meter(8, 10)), service(meter(1, 10)), service(meter(3, null))] });
    expect(near.resources).toEqual({ count: 1, tone: "accent", title: "1 near limit" });
    expect(navBadges({ ...base, services: [service(meter(7, 10))] }).resources).toBeNull();
  });

  it("counts a service once even with several flagged meters", () => {
    const b = navBadges({ ...base, services: [service(meter(12, 10), meter(9, 10)), service(meter(10, 10))] });
    expect(b.resources).toEqual({ count: 2, tone: "danger", title: "2 over limit" });
  });

  it("resources adds open incidents to the danger count and title", () => {
    const only = navBadges({ ...base, news: [incident(true), incident(false)] });
    expect(only.resources).toEqual({ count: 1, tone: "danger", title: "1 incident" });
    expect(navBadges({ ...base, news: [incident(true), incident(true)] }).resources?.title).toBe("2 incidents");
    const both = navBadges({ ...base, services: [service(meter(12, 10))], news: [incident(true)] });
    expect(both.resources).toEqual({ count: 2, tone: "danger", title: "1 over limit, 1 incident" });
    expect(navBadges({ ...base, news: [incident(false)] }).resources).toBeNull();
  });

  it("keeps near-limit as accent when only a resolved incident exists", () => {
    const b = navBadges({ ...base, services: [service(meter(8, 10))], news: [incident(false)] });
    expect(b.resources).toEqual({ count: 1, tone: "accent", title: "1 near limit" });
  });
});

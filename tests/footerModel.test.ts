import { describe, expect, it } from "vitest";
import { canRescan, footerModel, lastRefreshed, stateTone } from "../renderer/shell/footer/footerModel";

describe("footerModel", () => {
  const app = { view: "app", appId: "projects", recordId: null } as const;
  it("shows the count and the short version when the app reports no save state", () => {
    expect(footerModel(app, { count: "42 projects" }, "1.2.3")).toEqual({ count: "42 projects", state: { label: "v1.2.3", tone: "plain" } });
  });
  it("shows the save state in place of the version", () => {
    expect(footerModel(app, { saveState: "unsaved" }, "1").state).toEqual({ label: "Unsaved changes", tone: "unsaved" });
  });
  it("omits the count when the app reports none", () => {
    expect(footerModel(app, {}, "1").count).toBeUndefined();
  });
  it("ignores a leftover count in settings", () => {
    expect(footerModel({ view: "settings", page: "general" }, { count: "42 projects" }, "1")).toEqual({ state: { label: "v1", tone: "plain" } });
  });
});

describe("stateTone", () => {
  it("paints a saved state green, a failure red and everything else muted", () => {
    expect(stateTone("saved")).toBe("success");
    expect(stateTone("error")).toBe("danger");
    for (const t of ["saving", "unsaved", "plain"] as const) expect(stateTone(t)).toBe("muted");
  });
});

describe("canRescan", () => {
  it("needs a root and no running scan", () => {
    expect(canRescan(false, 1)).toBe(true);
    expect(canRescan(false, 0)).toBe(false);
    expect(canRescan(true, 2)).toBe(false);
  });
});

describe("lastRefreshed", () => {
  const H = 3_600_000;
  const now = 100 * H;
  it("shows the oldest part that has run", () => {
    const r = lastRefreshed({ projects: now - 30 * H, usage: now - 2 * H, news: now - 60_000 * 5 }, false, now);
    expect(r.label).toBe("Refreshed 30 h ago");
    expect(r.title).toBe("Projects: 30 h ago · Usage: 2 h ago · News: 5 min ago");
  });
  it("skips parts that never ran", () => {
    const r = lastRefreshed({ projects: null, usage: null, news: now - 3 * 60_000 }, false, now);
    expect(r.label).toBe("Refreshed 3 min ago");
    expect(r.title).toBe("Projects: never · Usage: never · News: 3 min ago");
  });
  it("says so when nothing has run", () => {
    expect(lastRefreshed({ projects: null, usage: null, news: null }, false, now).label).toBe("Not refreshed yet");
  });
  it("leaves out the parts whose feature is off", () => {
    const r = lastRefreshed({ projects: 1000 }, false, now);
    expect(r.title).toBe("Projects: 4 d ago");
    expect(r.title).not.toMatch(/Usage|News/);
    expect(r.label).toBe("Refreshed 4 d ago");
    const only = lastRefreshed({ projects: now - 2 * H, news: null }, false, now);
    expect(only.title).toBe("Projects: 2 h ago · News: never");
  });
  it("says Refreshing while any part runs", () => {
    expect(lastRefreshed({ projects: now, usage: null, news: null }, true, now).label).toBe("Refreshing…");
  });
});

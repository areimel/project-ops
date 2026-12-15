import { describe, expect, it } from "vitest";
import { footerModel, stateTone } from "../renderer/shell/footer/footerModel";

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
    expect(footerModel({ view: "settings" }, { count: "42 projects" }, "1")).toEqual({ state: { label: "v1", tone: "plain" } });
  });
});

describe("stateTone", () => {
  it("paints a saved state green, a failure red and everything else muted", () => {
    expect(stateTone("saved")).toBe("success");
    expect(stateTone("error")).toBe("danger");
    for (const t of ["saving", "unsaved", "plain"] as const) expect(stateTone(t)).toBe("muted");
  });
});

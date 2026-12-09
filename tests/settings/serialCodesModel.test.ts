import { describe, expect, it } from "vitest";
import { applyCode, collisionText, draftProblem, serialCodeRows } from "../../renderer/settings/serialCodesModel";

const projects = [{ category: "Tools" }, { category: "clients" }, { category: "" }, { category: "Clients" }, { category: "Personal" }];

describe("serialCodeRows", () => {
  it("lists each category once, A to Z, Uncategorised last", () => {
    const rows = serialCodeRows(projects, {});
    expect(rows.map((r) => [r.label, r.code, r.projects])).toEqual([
      ["clients", "CL", 2], ["Personal", "PE", 1], ["Tools", "TO", 1], ["Uncategorised", "XX", 1],
    ]);
  });
  it("shows overrides", () => {
    const r = serialCodeRows(projects, { clients: "CX" })[0];
    expect([r.override, r.code, r.auto]).toEqual(["CX", "CX", "CL"]);
  });
});

describe("draftProblem", () => {
  it("accepts blank and 2 or 3 letters or digits, any case", () => {
    expect(draftProblem("")).toBeNull();
    expect(draftProblem(" ab ")).toBeNull();
    expect(draftProblem("a1b")).toBeNull();
  });
  it("refuses the rest", () => {
    for (const t of ["a", "abcd", "a-", "é1"]) expect(draftProblem(t)).toBe("Use 2 or 3 letters or digits.");
  });
});

describe("applyCode", () => {
  it("sets an upper-case override", () => expect(applyCode({}, "tools", "tl", "TO")).toEqual({ tools: "TL" }));
  it("removes on blank or the automatic code", () => {
    expect(applyCode({ tools: "TL" }, "tools", " ", "TO")).toEqual({});
    expect(applyCode({ tools: "TL" }, "tools", "to", "TO")).toEqual({});
  });
  it("returns the same object when nothing changes", () => {
    const c = { tools: "TL" };
    expect(applyCode(c, "tools", "tl", "TO")).toBe(c);
    expect(applyCode(c, "other", "", "OT")).toBe(c);
    expect(applyCode(c, "tools", "x", "TO")).toBe(c);
  });
});

describe("collisionText", () => {
  it("is empty without collisions", () => expect(collisionText(serialCodeRows(projects, {}))).toEqual([]));
  it("names the categories that share a code", () => {
    const rows = serialCodeRows([{ category: "Clients" }, { category: "Clinic" }, { category: "Tools" }], {});
    expect(collisionText(rows)).toEqual(["CL is used by Clients and Clinic."]);
  });
  it("uses overrides and the Uncategorised label", () => {
    const rows = serialCodeRows([{ category: "" }, { category: "Tools" }], { tools: "XX" });
    expect(collisionText(rows)).toEqual(["XX is used by Tools and Uncategorised."]);
  });
});

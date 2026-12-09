import { describe, expect, it } from "vitest";
import {
  CATEGORY_CODES_MAX, SERIAL_MAX, assignSerials, autoCode, categoryCode, categoryKey, codeCollisions, formatSerial,
  healCategoryCodes, isCategoryCode,
} from "../../shared/projects";

describe("formatSerial", () => {
  it("pads to four digits", () => {
    expect(formatSerial("DT", 23)).toBe("DT-0023");
    expect(formatSerial("XX", 9999)).toBe("XX-9999");
  });
});

describe("autoCode", () => {
  it("follows the rules", () => {
    const cases: Record<string, string> = {
      "desktop-app-projects": "DA", "AI-harness-projects": "AH", "Claude-Tools": "CT", "freelancer-projects": "FR",
      Clients: "CL", Tools: "TO", Personal: "PE", "": "XX", "---": "XX", projects: "PR", "Café Work": "CW",
      myApps: "MA", A: "AX", "été": "ET",
    };
    for (const [input, code] of Object.entries(cases)) expect(autoCode(input), input).toBe(code);
  });
});

describe("categoryKey and isCategoryCode", () => {
  it("folds case, accents and padding", () => {
    expect(categoryKey("  Café Work ")).toBe("cafe work");
  });
  it("accepts 2 or 3 upper-case letters or digits", () => {
    for (const ok of ["AB", "A1", "ABC", "012"]) expect(isCategoryCode(ok)).toBe(true);
    for (const bad of ["A", "ABCD", "ab", "A-", "", 12, null]) expect(isCategoryCode(bad)).toBe(false);
  });
});

describe("healCategoryCodes", () => {
  it("upper-cases values, folds keys and drops bad entries", () => {
    expect(healCategoryCodes({ " Café ": " cf ", ok: "AB", bad: "a", num: 3, "": "ZZ", ["x".repeat(49)]: "ZZ" }))
      .toEqual({ cafe: "CF", ok: "AB" });
  });
  it("gives {} for non-objects", () => {
    for (const x of [undefined, null, 1, "x", [], [1]]) expect(healCategoryCodes(x)).toEqual({});
  });
  it("ignores __proto__", () => {
    const out = healCategoryCodes(JSON.parse('{"__proto__":"AB","a":"CD"}'));
    expect(out).toEqual({ a: "CD" });
    expect(Object.getPrototypeOf(out)).toBe(Object.prototype);
    expect(JSON.parse(JSON.stringify(out))).toEqual({ a: "CD" });
  });
  it("keeps at most 200", () => {
    const big = Object.fromEntries(Array.from({ length: 300 }, (_, i) => [`k${i}`, "AB"]));
    expect(Object.keys(healCategoryCodes(big))).toHaveLength(CATEGORY_CODES_MAX);
  });
});

describe("categoryCode", () => {
  it("prefers the override, by key", () => {
    expect(categoryCode("Clients", { clients: "ZZ" })).toBe("ZZ");
    expect(categoryCode("Café", { cafe: "KF" })).toBe("KF");
    expect(categoryCode("Clients", {})).toBe("CL");
    expect(categoryCode("constructor", {})).toBe("CO");
  });
});

const item = (serialNo: number | null, createdAt: number, id = "") => ({ serialNo, createdAt, id });

describe("assignSerials", () => {
  it("fills from empty in createdAt order, ties by index", () => {
    const out = assignSerials([item(null, 30, "c"), item(null, 10, "a"), item(null, 10, "b")]);
    expect(out.map((x) => [x.id, x.serialNo])).toEqual([["c", 3], ["a", 1], ["b", 2]]);
  });
  it("keeps existing numbers and continues after the max", () => {
    const out = assignSerials([item(5, 1), item(null, 2), item(2, 3)]);
    expect(out.map((x) => x.serialNo)).toEqual([5, 6, 2]);
  });
  it("nulls a later duplicate and renumbers it", () => {
    const out = assignSerials([item(3, 1, "a"), item(3, 2, "b")]);
    expect(out.map((x) => x.serialNo)).toEqual([3, 4]);
  });
  it("treats invalid numbers as empty", () => {
    const out = assignSerials([item(0, 1), item(-2, 2), item(1.5, 3), item(10000, 4)]);
    expect(out.map((x) => x.serialNo)).toEqual([1, 2, 3, 4]);
  });
  it("returns the same array when nothing changed", () => {
    const items = [item(1, 1), item(2, 2)];
    expect(assignSerials(items)).toBe(items);
    expect(assignSerials([])).toEqual([]);
  });
  it("does not mutate and reuses unchanged objects", () => {
    const a = item(1, 1), b = item(null, 2);
    const items = [a, b];
    const out = assignSerials(items);
    expect(b.serialNo).toBeNull();
    expect(items).toEqual([a, b]);
    expect(out).not.toBe(items);
    expect(out[0]).toBe(a);
    expect(out[1]).toEqual({ ...b, serialNo: 2 });
  });
  it("leaves null past the maximum", () => {
    const out = assignSerials([item(SERIAL_MAX, 1), item(null, 2)]);
    expect(out.map((x) => x.serialNo)).toEqual([SERIAL_MAX, null]);
  });
});

describe("codeCollisions", () => {
  it("groups distinct categories sharing a code", () => {
    expect(codeCollisions(["Clients", "clients", "Claude", "Tools", "Personal", "Pets"], {})).toEqual([
      { code: "CL", categories: ["Clients", "Claude"] },
      { code: "PE", categories: ["Personal", "Pets"] },
    ]);
  });
  it("respects overrides and counts the empty category", () => {
    expect(codeCollisions(["Clients", "Claude"], { claude: "CD" })).toEqual([]);
    expect(codeCollisions(["", "x"], {})).toEqual([{ code: "XX", categories: ["", "x"] }]);
  });
});

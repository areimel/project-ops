import { describe, expect, it } from "vitest";
import { nextMode } from "../renderer/shell/shellModel";

describe("nextMode", () => {
  it("cycles system, light, dark", () => {
    expect(nextMode("system")).toBe("light");
    expect(nextMode("light")).toBe("dark");
    expect(nextMode("dark")).toBe("system");
  });
});

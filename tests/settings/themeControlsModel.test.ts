import { describe, expect, it } from "vitest";
import { modeFromSwitch, modeFromSystemToggle, patchForVariant, selectedVariant } from "../../renderer/settings/themeControlsModel";

describe("themeControlsModel", () => {
  it("maps the dark switch to a mode", () => {
    expect(modeFromSwitch(true)).toBe("dark");
    expect(modeFromSwitch(false)).toBe("light");
  });
  it("turning follow-system off keeps the mode showing", () => {
    expect(modeFromSystemToggle(true, true)).toBe("system");
    expect(modeFromSystemToggle(false, true)).toBe("dark");
    expect(modeFromSystemToggle(false, false)).toBe("light");
  });
  it("patches the pair of the given mode", () => {
    expect(patchForVariant("light", "kojima:soft")).toEqual({ lightTheme: "kojima", lightContrast: "soft" });
    expect(patchForVariant("dark", "kojima:hard")).toEqual({ darkTheme: "kojima", darkContrast: "hard" });
  });
  it("ignores an invalid key", () => {
    expect(patchForVariant("dark", "nope:soft")).toEqual({});
    expect(patchForVariant("light", "kojima")).toEqual({});
  });
  it("reads the selected variant per mode", () => {
    const s = { lightTheme: "kojima", darkTheme: "kojima", lightContrast: "soft", darkContrast: "hard" } as const;
    expect(selectedVariant(s, "light")).toBe("kojima:soft");
    expect(selectedVariant(s, "dark")).toBe("kojima:hard");
  });
});

import { describe, expect, it } from "vitest";
import { ICON_SIZES } from "../../shared/appIcon";
import { iconFile, overridePaths, overrideTargets, trayFile, userHicolor } from "../../electron/features/appIconCore";

const HOME = "/home/owner";

describe("app icon files", () => {
  it("names the shipped PNGs per variant", () => {
    expect(iconFile("orange", 256)).toBe("app-icons/orange/256x256.png");
    expect(trayFile("light")).toBe("app-icons/light/tray.png");
  });
});

describe("dock overrides", () => {
  it("writes one file per size into the owner's hicolor folder, named like the .deb's icon", () => {
    const t = overrideTargets(HOME, "orange");
    expect(t.map((f) => f.size)).toEqual([...ICON_SIZES]);
    expect(t[0]).toEqual({
      size: 16,
      from: "app-icons/orange/16x16.png",
      to: "/home/owner/.local/share/icons/hicolor/16x16/apps/project-ops.png",
    });
    for (const f of t) expect(f.to.startsWith(userHicolor(HOME))).toBe(true);
  });

  it("needs none for the default: the .deb already ships it", () => {
    expect(overrideTargets(HOME, "charcoal")).toEqual([]);
  });

  it("lists every path an override could have, for removal", () => {
    expect(overridePaths(HOME)).toEqual(overrideTargets(HOME, "light").map((f) => f.to));
  });
});

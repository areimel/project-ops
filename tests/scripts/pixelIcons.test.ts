import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { PATHS } from "../../renderer/components/common/iconPaths";
import { bodyToPath, buildPaths, closeNames } from "../../scripts/lib/pixelIcons.mjs";

const require = createRequire(import.meta.url);
const set = require("@iconify-json/pixelarticons/icons.json") as { icons: Record<string, { body: string }> };
const list = JSON.parse(readFileSync("scripts/pixel-icons.json", "utf8")) as Record<string, string>;

describe("pixel icons", () => {
  it("generated iconPaths.ts matches the list and the installed set (run `pnpm icons` if not)", () => {
    expect(PATHS).toEqual(buildPaths(Object.keys(list), set));
  });

  it("every listed icon says what it is for", () => {
    for (const [name, purpose] of Object.entries(list)) expect(purpose.trim(), name).not.toBe("");
  });

  it("joins plain and grouped filled paths", () => {
    expect(bodyToPath("a", '<path fill="currentColor" d="M1 1h2z"/><path fill="currentColor" d="M3 3h2z"/>')).toBe("M1 1h2zM3 3h2z");
    expect(bodyToPath("b", '<g fill="currentColor"><path d="M1 1h2z"/><path d="M3 3h2z"/></g>')).toBe("M1 1h2zM3 3h2z");
  });

  it("refuses anything but filled paths", () => {
    expect(() => bodyToPath("c", '<path fill="currentColor" d="M1 1z" opacity=".5"/>')).toThrow(/not plain/);
    expect(() => bodyToPath("d", '<path fill="none" stroke="currentColor" d="M1 1z"/>')).toThrow(/not plain/);
  });

  it("refuses a name the set does not have, with suggestions", () => {
    expect(() => buildPaths(["git-brunch"], set)).toThrow(/no icon "git-brunch"; did you mean .*git-/);
    expect(closeNames("folder-open", ["folder", "folder-plus", "x"])).toEqual(["folder", "folder-plus"]);
  });
});

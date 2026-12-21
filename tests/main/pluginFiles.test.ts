import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync, existsSync } from "node:fs";
import { rename as realRename } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { installFiles, readPluginSource, removePluginFolder, scanPluginsFolder } from "../../electron/features/plugins/pluginFiles";
import { readSmallBytes, readSmallFileSync } from "../../electron/features/smallFile";
import { readCapped, readCappedBytes } from "../../electron/features/httpBody";
import type { PluginManifest } from "../../shared/plugins/manifest";

let root: string;
let outside: string;
beforeEach(() => {
  const base = mkdtempSync(join(tmpdir(), "plugin-files-"));
  root = join(base, "plugins");
  outside = join(base, "outside");
  mkdirSync(root);
  mkdirSync(outside);
});
afterEach(() => rmSync(join(root, ".."), { recursive: true, force: true }));

const plugin = (name: string, text = "{}") => {
  mkdirSync(join(root, name), { recursive: true });
  writeFileSync(join(root, name, "manifest.json"), text);
};
const man = (renderer: boolean) => ({ renderer }) as PluginManifest;

describe("scanPluginsFolder", () => {
  it("is [] for a missing root", async () => {
    expect(await scanPluginsFolder(join(root, "nope"))).toEqual({ entries: [], present: [] });
  });
  it("is null when the root exists but cannot be read (a regular file: ENOTDIR)", async () => {
    const file = join(root, "..", "not-a-folder");
    writeFileSync(file, "x");
    expect(await scanPluginsFolder(file)).toBeNull();
  });
  it("skips dot-folders, symlinked folders, files and non-ids; cleans leftovers", async () => {
    plugin("p-one");
    mkdirSync(join(root, "..x"));
    mkdirSync(join(root, ".staging-a-1"));
    mkdirSync(join(root, ".old-a-1"));
    mkdirSync(join(root, "Bad_Name"));
    symlinkSync(outside, join(root, "linked"));
    writeFileSync(join(root, "plain-file"), "x");
    const r = (await scanPluginsFolder(root))!;
    expect(r.entries).toEqual([{ folder: "p-one", manifestText: "{}" }]);
    expect(r.present).toEqual(expect.arrayContaining(["p-one", "linked"]));   // a symlinked plugin folder is present, not listed
    expect(r.present).not.toContain("Bad_Name");
    expect(existsSync(join(root, ".staging-a-1"))).toBe(false);
    expect(existsSync(join(root, ".old-a-1"))).toBe(false);
  });
  it("gives null text for a symlinked, huge or folder manifest", async () => {
    writeFileSync(join(outside, "m.json"), "{}");
    mkdirSync(join(root, "p-link"));
    symlinkSync(join(outside, "m.json"), join(root, "p-link", "manifest.json"));
    plugin("p-big", "x".repeat(10 * 1024 * 1024));
    mkdirSync(join(root, "p-dir", "manifest.json"), { recursive: true });
    const r = (await scanPluginsFolder(root))!.entries;
    expect(r.map((x) => x.manifestText)).toEqual([null, null, null]);
    expect(r.map((x) => x.folder)).toEqual(["p-big", "p-dir", "p-link"]);
  });
  it("lists at most 50 folders, by name", async () => {
    for (let i = 0; i < 60; i++) plugin(`pl-${String(i).padStart(2, "0")}`);
    const scan = (await scanPluginsFolder(root))!;
    expect(scan.entries).toHaveLength(50);
    expect(scan.entries[0].folder).toBe("pl-00");
    expect(scan.present).toHaveLength(60);   // the ten past the cap keep their rows
  });
});

describe("readPluginSource", () => {
  it("copies only the plan's names", async () => {
    const dir = join(root, "p-one");
    plugin("p-one");
    for (const n of ["main.js", "styles.css", "host.js", "x.txt"]) writeFileSync(join(dir, n), n);
    expect([...(await readPluginSource(dir, man(true))).keys()]).toEqual(["manifest.json", "main.js", "styles.css"]);
    expect([...(await readPluginSource(dir, man(false))).keys()]).toEqual(["manifest.json"]);
  });
  it("refuses a code plugin with no main.js", async () => {
    plugin("p-one");
    await expect(readPluginSource(join(root, "p-one"), man(true))).rejects.toThrow("main.js is missing, too large or not a regular file.");
  });
});

describe("installFiles", () => {
  const files = (text: string) => new Map([["manifest.json", Buffer.from(text)]]);
  it("swaps in the new folder and leaves no staging or old folder", async () => {
    plugin("p-one", "old");
    await installFiles(root, "p-one", files("new"), 5);
    expect(readFileSync(join(root, "p-one", "manifest.json"), "utf8")).toBe("new");
    expect(readdirSync(root)).toEqual(["p-one"]);
  });
  it("installs where nothing was", async () => {
    await installFiles(root, "p-two", files("a"), 5);
    expect(readdirSync(root)).toEqual(["p-two"]);
  });
  it("a failed swap leaves the installed version byte-identical", async () => {
    plugin("p-one", "old");
    const rename = vi.fn().mockImplementationOnce(realRename).mockRejectedValueOnce(new Error("EIO"));
    await expect(installFiles(root, "p-one", files("new"), 2, { rename })).rejects.toThrow();
    expect(readFileSync(join(root, "p-one", "manifest.json"), "utf8")).toBe("old");
    expect(readdirSync(root)).toEqual(["p-one"]);
  });
  it("refuses a name outside PLUGIN_FILES before writing anything", async () => {
    await expect(installFiles(root, "p-one", new Map([["host.js", Buffer.from("x")]]), 1)).rejects.toThrow();
    await expect(installFiles(root, "p-one", new Map([["../x", Buffer.from("x")]]), 1)).rejects.toThrow();
    expect(readdirSync(root)).toEqual([]);
  });
});

describe("removePluginFolder", () => {
  it("deletes a folder", async () => {
    plugin("p-one");
    await removePluginFolder(root, "p-one");
    expect(readdirSync(root)).toEqual([]);
    await removePluginFolder(root, "p-one");
  });
  it("deletes the link, not its target", async () => {
    writeFileSync(join(outside, "keep.txt"), "k");
    symlinkSync(outside, join(root, "p-link"));
    await removePluginFolder(root, "p-link");
    expect(readdirSync(root)).toEqual([]);
    expect(readFileSync(join(outside, "keep.txt"), "utf8")).toBe("k");
  });
});

describe("small readers and readCappedBytes", () => {
  it("readSmallBytes and readSmallFileSync follow the same rules", async () => {
    const f = join(outside, "a.txt");
    writeFileSync(f, "abc");
    symlinkSync(f, join(outside, "l"));
    expect((await readSmallBytes(f, 3))?.toString()).toBe("abc");
    expect(await readSmallBytes(f, 2)).toBeNull();
    expect(await readSmallBytes(join(outside, "l"), 10)).toBeNull();
    expect(readSmallFileSync(f, 3)).toBe("abc");
    expect(readSmallFileSync(f, 2)).toBeNull();
    expect(readSmallFileSync(join(outside, "l"), 10)).toBeNull();
    expect(readSmallFileSync(outside, 10)).toBeNull();
  });
  it("readCappedBytes caps and readCapped decodes", async () => {
    const sig = new AbortController().signal;
    expect((await readCappedBytes(new Response("héllo"), sig, 100, () => new Error("big"))).length).toBe(6);
    expect(await readCapped(new Response("héllo"), sig, 100, () => new Error("big"))).toBe("héllo");
    await expect(readCappedBytes(new Response("héllo"), sig, 3, () => new Error("big"))).rejects.toThrow("big");
  });
});

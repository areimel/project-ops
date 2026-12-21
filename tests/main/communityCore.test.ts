import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { COMMUNITY_LIST_MAX_BYTES, communityViews, downloadAndCheck } from "../../electron/features/plugins/communityCore";
import type { RegistryEntry } from "../../shared/plugins/registry";

const sha = (b: Buffer) => createHash("sha256").update(b).digest("hex");
const manifest = Buffer.from(JSON.stringify({ manifestVersion: 1, id: "theme-pack", name: "Theme pack", version: "1.0.0", minAppVersion: "0.13.0" }));
const entryFor = (files: Record<string, Buffer>, over: Partial<RegistryEntry> = {}): RegistryEntry => ({
  id: "theme-pack", name: "Theme pack", author: "A", description: "", version: "1.0.0", minAppVersion: "0.13.0", kind: "data",
  files: Object.entries(files).map(([name, b]) => ({ name, size: b.length, sha256: sha(b) })), ...over,
});
const fakeFetch = (files: Record<string, Buffer>) => vi.fn(async (name: string) => files[name]);

describe("downloadAndCheck", () => {
  it("returns the files and the manifest", async () => {
    const r = await downloadAndCheck(entryFor({ "manifest.json": manifest }), fakeFetch({ "manifest.json": manifest }));
    expect(r.manifest.id).toBe("theme-pack");
    expect(r.files.get("manifest.json")).toEqual(manifest);
  });
  it("a wrong hash installs nothing", async () => {
    const tampered = Buffer.from(manifest.toString().replace("Theme pack", "Theme packX"));
    const same = Buffer.alloc(manifest.length, tampered);
    await expect(downloadAndCheck(entryFor({ "manifest.json": manifest }), fakeFetch({ "manifest.json": same }))).rejects.toThrow("does not match the community list");
  });
  it("a file larger than listed", async () => {
    const f = fakeFetch({ "manifest.json": Buffer.concat([manifest, Buffer.from(" ")]) });
    await expect(downloadAndCheck(entryFor({ "manifest.json": manifest }), f)).rejects.toThrow("larger than the community list says");
    expect(f).toHaveBeenCalledWith("manifest.json", manifest.length);
  });
  it("the manifest's id or version differs from the list", async () => {
    const e = entryFor({ "manifest.json": manifest });
    await expect(downloadAndCheck({ ...e, id: "other-one" }, fakeFetch({ "manifest.json": manifest }))).rejects.toThrow("The downloaded plugin does not match");
    await expect(downloadAndCheck({ ...e, version: "2.0.0" }, fakeFetch({ "manifest.json": manifest }))).rejects.toThrow("The downloaded plugin does not match");
  });
  it("the network drops after the first file", async () => {
    const css = Buffer.from("a{}");
    const e = entryFor({ "manifest.json": manifest, "styles.css": css });
    let n = 0;
    const f = vi.fn(async (name: string) => { if (++n === 2) throw new Error("Could not reach GitHub."); return name === "manifest.json" ? manifest : css; });
    await expect(downloadAndCheck(e, f)).rejects.toThrow("Could not reach GitHub.");
    expect(f).toHaveBeenCalledTimes(2);
  });
  it("fetches in list order, one at a time", async () => {
    const css = Buffer.from("a{}");
    const order: string[] = [];
    const f = async (name: string) => { order.push(`start ${name}`); await Promise.resolve(); order.push(`end ${name}`); return name === "manifest.json" ? manifest : css; };
    await downloadAndCheck(entryFor({ "manifest.json": manifest, "styles.css": css }), f);
    expect(order).toEqual(["start manifest.json", "end manifest.json", "start styles.css", "end styles.css"]);
  });
  it("a manifest that is not JSON", async () => {
    const junk = Buffer.from("not json");
    await expect(downloadAndCheck(entryFor({ "manifest.json": junk }), fakeFetch({ "manifest.json": junk }))).rejects.toThrow("does not match");
  });
});

describe("communityViews", () => {
  const e = (id: string, version: string, min = "0.13.0") => entryFor({ "manifest.json": manifest }, { id, version, minAppVersion: min });
  it("marks needs-app, installedVersion and update", () => {
    const v = communityViews([e("aa-one", "1.1.0"), e("bb-two", "1.0.0"), e("cc-three", "1.0.0", "0.20.0"), e("dd-four", "1.0.0")],
      new Map([["aa-one", "1.0.0"], ["bb-two", "1.0.0"]]), "0.13.0");
    expect(v[0]).toMatchObject({ state: "ok", installedVersion: "1.0.0", update: true });
    expect(v[1]).toMatchObject({ installedVersion: "1.0.0", update: false });
    expect(v[2]).toMatchObject({ state: "needs-app", reason: "Needs Project Ops 0.20.0 or later.", installedVersion: null, update: false });
    expect(v[3]).toMatchObject({ state: "ok", reason: "", installedVersion: null, update: false });
  });
  it("exports the list cap", () => expect(COMMUNITY_LIST_MAX_BYTES).toBe(524288));
});

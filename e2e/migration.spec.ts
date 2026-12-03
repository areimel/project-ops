import { DatabaseSync } from "node:sqlite";
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, expectText, invokeIn, test } from "./app";

const DB = "project-ops.db";
const LEGACY = ["projects", "resource-links", "dashboard-notes", "tasks"];
const names = (dir: string): string[] => readdirSync(dir);
const migrated = (dir: string): string[] => names(dir).filter((n) => /\.json\.migrated-\d+$/.test(n)).sort();
const len = async (page: import("@playwright/test").Page, channel: string) => ((await invokeIn<unknown[]>(page, channel)) ?? []).length;

function makeNewerDb(path: string): void {
  const db = new DatabaseSync(path);
  db.exec("PRAGMA user_version = 999");
  db.close();
}

test("first launch imports the JSON files", async ({ launch, profile }) => {
  writeFileSync(join(profile, "window-state.json"), JSON.stringify({ bounds: { x: 10, y: 10, width: 1100, height: 700 }, maximized: false }));
  const windowStateBefore = statSync(join(profile, "window-state.json")).mtimeMs;
  const before = names(profile);
  for (const n of LEGACY) expect(before).toContain(`${n}.json`);

  const { page } = await launch("project-ops://open/projects");
  await expect(page.locator(".projects-card")).toHaveCount(5);
  await expect.poll(() => existsSync(join(profile, DB))).toBe(true);

  const after = names(profile);
  for (const n of LEGACY) {
    expect(after).not.toContain(`${n}.json`);
    expect(after.some((f) => f.startsWith(`${n}.json.migrated-`))).toBe(true);
  }
  expect(after).toContain("window-state.json");
  expect(statSync(join(profile, "window-state.json")).mtimeMs).toBe(windowStateBefore);
});

test("second launch shows the same data and imports nothing", async ({ launch, relaunch, profile }) => {
  let { page } = await launch();
  await expect.poll(() => len(page, "projects:list")).toBe(6);
  const files = migrated(profile);
  expect(files.length).toBeGreaterThanOrEqual(LEGACY.length);
  const mtimes = files.map((f) => statSync(join(profile, f)).mtimeMs);

  ({ page } = await relaunch("project-ops://open/projects"));
  await expect(page.locator(".projects-card")).toHaveCount(5);
  expect(await len(page, "projects:list")).toBe(6);
  expect(await len(page, "tasks:list")).toBe(7);
  expect(migrated(profile)).toEqual(files);
  expect(migrated(profile).map((f) => statSync(join(profile, f)).mtimeMs)).toEqual(mtimes);
});

test.describe("empty profile", () => {
  test.use({ seed: "empty" });
  test("launches clean", async ({ launch, profile }) => {
    const { page } = await launch();
    await expectText(page, "no projects yet");
    await expect.poll(() => existsSync(join(profile, DB))).toBe(true);
    expect(await len(page, "projects:list")).toBe(0);
    expect(migrated(profile)).toEqual([]);
  });
});

test.describe("garbage database", () => {
  test.use({ seed: "empty" });
  test("is quarantined and the app opens empty", async ({ launch, profile }) => {
    writeFileSync(join(profile, DB), "garbage");
    const { page } = await launch();
    await expectText(page, "no projects yet");
    expect(await len(page, "projects:list")).toBe(0);
    const aside = names(profile).filter((n) => n.startsWith(`${DB}.unreadable-`));
    expect(aside).toHaveLength(1);
    expect(readFileSync(join(profile, aside[0]), "utf8")).toBe("garbage");
    expect(statSync(join(profile, DB)).size).toBeGreaterThan(0);
  });
});

test.describe("newer database", () => {
  test.use({ seed: "empty" });

  test("shows the newer message and is not written", async ({ launch, profile }) => {
    const path = join(profile, DB);
    makeNewerDb(path);
    const before = statSync(path);
    const { app, page } = await launch("project-ops://open/projects");
    await expectText(page, "projects could not be loaded", "saved by a newer version");
    await app.close();
    const after = statSync(path);
    expect(after.size).toBe(before.size);
    expect(after.mtimeMs).toBe(before.mtimeMs);
    expect(names(profile).filter((n) => n.includes(".unreadable-"))).toEqual([]);
  });

  test("reset starts fresh", async ({ launch, profile }) => {
    const path = join(profile, DB);
    makeNewerDb(path);
    const { page } = await launch("project-ops://settings");
    await page.getByRole("button", { name: "Reset all data" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Reset all data" }).click();
    await expectText(page, "data reset");
    expect(names(profile).some((n) => n.startsWith(`${DB}.newer-`))).toBe(true);
    expect(statSync(path).size).toBeGreaterThan(0);
    expect(await len(page, "projects:list")).toBe(0);
    await invokeIn(page, "notes:create", { kind: "note", text: "fresh start" });
    expect(await len(page, "notes:list")).toBe(1);
  });
});

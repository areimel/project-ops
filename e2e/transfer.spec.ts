import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, goTo, expectText, invokeIn, stubDialogs, test } from "./app";

const count = async (page: import("@playwright/test").Page, channel: string) => ((await invokeIn<unknown[]>(page, channel)) ?? []).length;

test("export, reset and import round-trip every collection", async ({ launch, profile }) => {
  const { app, page } = await launch("project-ops://settings");
  const file = join(profile, "export.json");
  await stubDialogs(app, { save: file, open: file });

  await page.getByRole("button", { name: "Export data" }).click();
  await expectText(page, "data exported");
  expect(existsSync(file)).toBe(true);
  const bundle = JSON.parse(readFileSync(file, "utf8")) as { format: string; version: number; collections: Record<string, { length?: number } | unknown> };
  expect(bundle.format).toBe("project-ops");
  expect(bundle.version).toBe(1);
  expect(Object.keys(bundle.collections)).toEqual(expect.arrayContaining(["projects", "resource-links", "dashboard-notes", "tasks"]));

  const before = {
    projects: await count(page, "projects:list"), links: await count(page, "resources:list"),
    notes: await count(page, "notes:list"), tasks: await count(page, "tasks:list"),
  };
  expect(before).toEqual({ projects: 6, links: 6, notes: 4, tasks: 7 });

  await page.getByRole("button", { name: "Reset all data" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Reset all data" }).click();
  await expectText(page, "data reset");
  expect(await count(page, "projects:list")).toBe(0);
  expect(await count(page, "resources:list")).toBe(0);
  expect(await count(page, "notes:list")).toBe(0);
  expect(await count(page, "tasks:list")).toBe(0);

  await page.getByRole("button", { name: "Import data" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Choose file" }).click();
  await expectText(page, "data imported");
  await expect.poll(async () => ({
    projects: await count(page, "projects:list"), links: await count(page, "resources:list"),
    notes: await count(page, "notes:list"), tasks: await count(page, "tasks:list"),
  })).toEqual(before);

  // The data is back on the screens too.
  await goTo(page, "Projects");
  await expect(page.locator(".projects-card")).toHaveCount(5);
  await expect(page.locator(".projects-card-name-text").first()).toHaveText("Atlas site");
});

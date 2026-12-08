import { expect, goTo, expectText, invokeIn, taskColumns, test } from "./app";

const QUIET = "1000000000000003";
const HARBOR = "1000000000000002";
const TODO = "Book the e2e dentist";
const NOTE_TEXT = "Hosting renewals are due in January.";

test("what the owner changes survives a relaunch", async ({ launch, relaunch }) => {
  let { page } = await launch("project-ops://open/projects");

  // Rename quiet-garden and add a tag.
  await page.locator(`.projects-card[data-project-id="${QUIET}"]`).getByRole("button", { name: "Edit project" }).click();
  let dialog = page.getByRole("dialog", { name: "Edit project" });
  await dialog.getByLabel("Name", { exact: true }).fill("quiet-garden-two");
  await dialog.getByRole("combobox", { name: "Tags" }).fill("e2e-tag");
  await page.keyboard.press("Enter");
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.locator(`.projects-card[data-project-id="${QUIET}"] .projects-card-name-text`)).toHaveText("quiet-garden-two");

  // Pin harbor-api.
  await page.locator(`.projects-card[data-project-id="${HARBOR}"]`).getByRole("button", { name: "Pin to the top" }).click();
  await expect(page.locator(`.projects-card[data-project-id="${HARBOR}"] .projects-card-pin`)).toHaveCount(1);

  // Dashboard: add a to-do and check it, remove a note (the toast's Undo is not used), add a resource link.
  await goTo(page, "Dashboard");
  await page.getByLabel("New to-do").fill(TODO);
  await page.getByLabel("New to-do").press("Enter");
  await expect(page.getByText(TODO, { exact: true })).toBeVisible();
  await page.getByRole("checkbox", { name: `Done: ${TODO}` }).check({ force: true });
  await expect(page.getByRole("checkbox", { name: `Done: ${TODO}` })).toBeChecked();
  await page.getByRole("button", { name: /^Remove: Hosting renewals/ }).click();
  await expect(page.getByText(NOTE_TEXT)).toHaveCount(0);
  await page.getByRole("button", { name: "Add link" }).click();
  dialog = page.getByRole("dialog", { name: "Add a link" });
  await dialog.getByLabel("Name").fill("E2E Tool");
  await dialog.getByLabel("Group").fill("E2E");
  await dialog.getByLabel("Address").fill("https://e2e.example.com/");
  await dialog.getByRole("button", { name: "Add link" }).click();
  await expect(dialog).toHaveCount(0);
  await expectText(page, "e2e tool");

  // Tasks: create one and move it to In progress, then put it first in that column.
  await goTo(page, "Tasks");
  await page.getByRole("button", { name: "New task" }).click();
  dialog = page.getByRole("dialog", { name: "New task" });
  await dialog.getByLabel("Title").fill("E2E moved task");
  await dialog.getByRole("button", { name: "Add task" }).click();
  await expect(dialog).toHaveCount(0);
  await page.getByRole("button", { name: "E2E moved task", exact: true }).click();
  dialog = page.getByRole("dialog", { name: "Edit task" });
  await dialog.getByRole("button", { name: "Status" }).click();
  await page.getByRole("option", { name: "In progress" }).click();
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(dialog).toHaveCount(0);
  await expect.poll(async () => (await taskColumns(page)).doing).toEqual(["Final copy review with the client", "E2E moved task"]);
  const tasks = await invokeIn<{ id: string; title: string }[]>(page, "tasks:list");
  const moved = tasks.find((t) => t.title === "E2E moved task")!;
  const first = tasks.find((t) => t.title === "Final copy review with the client")!;
  await invokeIn(page, "tasks:move", moved.id, "doing", first.id);
  await expect.poll(async () => (await taskColumns(page)).doing).toEqual(["E2E moved task", "Final copy review with the client"]);
  const columnsBefore = await taskColumns(page);

  // Light mode.
  await page.getByRole("button", { name: /^Open settings/ }).click();
  const follow = page.getByRole("switch", { name: "Follow system" }).first();
  if ((await follow.getAttribute("aria-checked")) === "true") await follow.click();
  const dark = page.getByRole("switch", { name: "Dark mode" }).first();
  if ((await dark.getAttribute("aria-checked")) === "true") await dark.click();
  await expect(page.locator("html")).toHaveAttribute("data-mode", "light");

  // Relaunch the same profile and look at everything again.
  ({ page } = await relaunch("project-ops://open/projects"));
  await expect(page.locator("html")).toHaveAttribute("data-mode", "light");
  const quiet = page.locator(`.projects-card[data-project-id="${QUIET}"]`);
  await expect(quiet.locator(".projects-card-name-text")).toHaveText("quiet-garden-two");
  await expect(quiet.getByText("e2e-tag", { exact: true })).toBeVisible();
  await expect(page.locator(`.projects-card[data-project-id="${HARBOR}"] .projects-card-pin`)).toHaveCount(1);

  await goTo(page, "Dashboard");
  await expect(page.getByRole("checkbox", { name: `Done: ${TODO}` })).toBeChecked();
  await expect(page.getByText(NOTE_TEXT)).toHaveCount(0);
  await expectText(page, "e2e e2e tool");

  await goTo(page, "Tasks");
  await expect.poll(async () => taskColumns(page)).toEqual(columnsBefore);
});

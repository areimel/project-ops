import { bodyText, expect, expectText, test } from "./app";

test.describe("seeded profile", () => {
  test("dashboard shows the plate, attention, pinned, activity and tasks", async ({ launch }) => {
    const { page } = await launch();
    await expectText(page, "6 total", "4 active", "1 paused", "1 archived", "1 uncommitted", "1 missing", "6 tasks", "1 overdue");
    await expectText(page, "vanished-does-not-exist", "harbor-api", "quiet-garden", "atlas site", "2026-12-05");
    await expectText(page, "status page", "cloudflare", "netlify", "namecheap", "plausible");
    await expect(page.getByRole("region", { name: "Situation board" })).toContainText("Activity");
    await expectText(page, "set up redirects from the old domain", "final copy review with the client", "6 open");
  });

  test("grid shows the five visible projects", async ({ launch }) => {
    const { page } = await launch("project-ops://open/projects");
    await expect(page.locator(".projects-card")).toHaveCount(5);
    const names = await page.locator(".projects-card-name-text").allInnerTexts();
    expect(names.slice().sort()).toEqual(["Atlas site", "harbor-api", "quiet-garden", "scratch-notes", "vanished-does-not-exist"]);
    expect(names[0]).toBe("Atlas site");   // the pinned row comes first
    expect(names).not.toContain("old-brochure");
  });

  test("dossier of atlas-site shows its client, site and links", async ({ launch }) => {
    const { page } = await launch("project-ops://open/projects/1000000000000001");
    await expectText(page, "atlas site", "atlas coffee", "netlify", "atlas.example.com", "2026-12-05", "main",
      "github.com/example/atlas-site", "stack node astro typescript", "services design build seo", "dns is with the client");
    for (const l of ["Repo", "Site", "Docs"]) await expect(page.getByRole("button", { name: l, exact: true }).first()).toBeVisible();
    await expectText(page, "set up redirects from the old domain", "final copy review with the client");
  });

  test("tasks board has the seeded columns", async ({ launch }) => {
    const { page } = await launch("project-ops://open/tasks");
    const counts = async () => page.locator(".tasks-column").evaluateAll((cols) =>
      Object.fromEntries(cols.map((c) => [c.getAttribute("data-status"), Array.from(c.querySelectorAll(".tasks-card-title")).map((t) => (t as HTMLElement).innerText)])));
    await expect.poll(async () => Object.values(await counts()).flat().length).toBe(7);
    const cols = await counts();
    expect(cols.backlog.sort()).toEqual(["Add rate limiting to the public endpoints", "Try a lighter photo gallery"]);
    expect(cols.todo.sort()).toEqual(["Renew the Cloudflare plan", "Rotate the staging API keys", "Set up redirects from the old domain"]);
    expect(cols.doing).toEqual(["Final copy review with the client"]);
    expect(cols.done).toEqual(["Write the deployment notes"]);
  });

  test("settings opens on General and has a page per section", async ({ launch }) => {
    const { page } = await launch("project-ops://settings");
    const pages = page.getByRole("navigation", { name: "Settings pages" });
    for (const name of ["General", "Projects", "Appearance", "Features", "Plugins", "News", "Data", "About"]) {
      await expect(pages.getByRole("button", { name, exact: true })).toBeVisible();
    }
    await expectText(page, "dark mode", "code editor", "close to tray");

    await pages.getByRole("button", { name: "Projects", exact: true }).click();
    await expectText(page, "no scan folders yet");

    await pages.getByRole("button", { name: "Data", exact: true }).click();
    await expectText(page, "export data", "import data", "reset all data");
  });
});

test.describe("empty profile", () => {
  test.use({ seed: "empty" });
  test("dashboard has no projects", async ({ launch }) => {
    const { page } = await launch();
    await expectText(page, "no projects yet", "no open tasks", "0 open");
  });
});

test.describe("light profile", () => {
  test.use({ seed: "light" });
  test("starts in light mode", async ({ launch }) => {
    const { page } = await launch();
    await expect(page.locator("html")).toHaveAttribute("data-mode", "light");
  });
});

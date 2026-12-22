import type { Locator, Page } from "@playwright/test";
import { expect, invokeIn, test, type Running } from "./app";

const ATLAS = "1000000000000001";
const HARBOR = "1000000000000002";
const GARDEN = "1000000000000003";
const PROJECTS = "project-ops://open/projects";

const slider = (page: Page) => page.getByRole("region", { name: "Pinned" });
const sliderCard = (page: Page, id: string) => slider(page).locator(`[data-project-id="${id}"]`);
const gridCards = (page: Page) => page.locator(".projects-results .projects-card");
const search = (page: Page) => page.getByRole("searchbox", { name: "Search projects" });
const next = (page: Page) => page.getByRole("button", { name: "Next pinned projects" });
const previous = (page: Page) => page.getByRole("button", { name: "Previous pinned projects" });
const scrollTop = (page: Page) => page.locator(".projects-main").evaluate((el) => el.scrollTop);

/** How far the bar's top is below the scroller's top, in whole pixels. */
const barOffset = (page: Page) => page.evaluate(() =>
  Math.round(document.querySelector(".projects-bar")!.getBoundingClientRect().top - document.querySelector(".projects-main")!.getBoundingClientRect().top));

/** Whether the element lies inside the box of `outer`, sideways. */
const within = (inner: Locator, outer: string) => inner.evaluate((el, sel) => {
  const a = el.getBoundingClientRect();
  const b = document.querySelector(sel)!.getBoundingClientRect();
  return a.left >= b.left - 1 && a.right <= b.right + 1;
}, outer);

/** The seed pins atlas only; pin two more, so the row has three. */
async function pinThree({ page }: Running): Promise<void> {
  for (const id of [HARBOR, GARDEN]) await invokeIn(page, "projects:update", id, { pinned: true });
  await expect(slider(page).locator(".projects-card")).toHaveCount(3);
}

test.describe("pinned row", () => {
  test("search filters the grid and leaves the pinned row", async ({ launch }) => {
    const run = await launch(PROJECTS);
    await pinThree(run);
    const { page } = run;
    await expect(gridCards(page)).toHaveCount(2);
    await search(page).fill("scratch");
    await expect(gridCards(page)).toHaveCount(1);
    await expect(slider(page).locator(".projects-card")).toHaveCount(3);
    await search(page).fill("harbor");
    await expect(page.locator(".projects-results")).toContainText("1 pinned project matches. It is in the Pinned row above.");
    await expect(slider(page).locator(".projects-card")).toHaveCount(3);
  });

  test("previous and next move the row, and a card still works after a drag", async ({ launch }) => {
    const run = await launch(PROJECTS);
    await pinThree(run);
    const { page } = run;
    const first = slider(page).locator(".projects-card").first();
    const x = async () => Math.round((await first.boundingBox())!.x);
    const start = await x();
    await expect(previous(page)).toHaveAttribute("aria-disabled", "true");
    await next(page).click();
    await expect.poll(x).toBeLessThan(start - 100);
    await previous(page).click();
    await expect.poll(x).toBe(start);

    const box = (await first.boundingBox())!;
    await page.mouse.move(box.x + box.width - 20, box.y + 60);
    await page.mouse.down();
    await page.mouse.move(box.x + 60, box.y + 60, { steps: 12 });
    await page.mouse.up();
    await expect.poll(x).toBeLessThan(start - 100);
    const second = slider(page).locator(".projects-card").nth(1);
    await second.locator(".projects-card-name-text").click();
    await expect(page.getByRole("button", { name: "All projects" })).toBeVisible();
  });

  test("Tab brings a later card into view", async ({ launch }) => {
    const run = await launch(PROJECTS);
    await pinThree(run);
    const { page } = run;
    const cards = slider(page).locator(".projects-card");
    await cards.first().locator(".projects-card-name-text").focus();
    const last = cards.nth(2);
    for (let i = 0; i < 60 && !(await last.evaluate((el) => el.contains(document.activeElement))); i++) await page.keyboard.press("Tab");
    expect(await last.evaluate((el) => el.contains(document.activeElement))).toBe(true);
    await expect.poll(() => within(last, ".projects-pinned-swiper")).toBe(true);
    expect(await page.locator(".projects-pinned-swiper").evaluate((el) => el.scrollLeft)).toBe(0);
  });

  test("a deep link to a pinned project returns to its card in the row", async ({ launch, relaunch }) => {
    await pinThree(await launch(PROJECTS));
    // Last by name, so the row has to slide to show it.
    const { page } = await relaunch(`${PROJECTS}/${GARDEN}`);
    await page.getByRole("button", { name: "All projects" }).click();
    const card = sliderCard(page, GARDEN);
    await expect(card.locator(".projects-card-name-text")).toBeFocused();
    await expect.poll(() => within(card, ".projects-pinned-swiper")).toBe(true);
    await expect(card).toBeInViewport();
    expect(await page.locator(".projects-pinned-swiper").evaluate((el) => el.scrollLeft)).toBe(0);
  });
});

test.describe("the sticky bar", () => {
  test("stays at the top while the grid scrolls, and focusing search does not move it", async ({ launch }) => {
    const run = await launch(PROJECTS);
    await pinThree(run);
    const { page } = run;
    await page.getByRole("radio", { name: "Large" }).click();
    expect(await barOffset(page)).toBeGreaterThan(100);
    await page.locator(".projects-main").evaluate((el) => { el.scrollTop = el.scrollHeight; });
    await expect.poll(() => barOffset(page)).toBe(0);
    const top = await scrollTop(page);
    await page.locator(".projects-main").focus();
    await page.keyboard.press("/");
    await expect(search(page)).toBeFocused();
    expect(await scrollTop(page)).toBe(top);
  });

  test("a tag on a pinned card filters the grid and brings the bar to the top", async ({ launch }) => {
    const run = await launch(PROJECTS);
    await pinThree(run);
    const { page } = run;
    await sliderCard(page, ATLAS).getByRole("button", { name: "web", exact: true }).click();
    await expect(page.getByRole("group", { name: "Active filters" })).toContainText("web");
    await expect.poll(() => barOffset(page)).toBe(0);
  });

  test("the sort menu opens fully when the bar is low in the window", async ({ launch }) => {
    const run = await launch(PROJECTS);
    await pinThree(run);
    const { page } = run;
    await page.getByRole("button", { name: "Sort projects" }).click();
    await expect(page.getByRole("option", { name: "Last edited" })).toBeInViewport({ ratio: 1 });
  });

  test("the row and the bar stay put when the table scrolls sideways", async ({ launch }) => {
    const run = await launch(PROJECTS);
    await pinThree(run);
    const { page } = run;
    await page.getByRole("radio", { name: "Table" }).click();
    const scroller = page.locator(".projects-main");
    const moved = await scroller.evaluate((el) => { el.scrollLeft = 1000; el.scrollTop = el.scrollHeight; return el.scrollLeft; });
    expect(moved).toBeGreaterThan(0);
    expect(await within(page.locator(".projects-bar"), ".projects-main")).toBe(true);
    expect(await within(slider(page), ".projects-main")).toBe(true);
    // The table's header sticks just under the bar.
    const height = await page.locator(".projects-bar").evaluate((el) => (el as HTMLElement).offsetHeight);
    await expect(page.locator(".projects-table thead th").first()).toHaveCSS("top", `${height}px`);
  });

  test("says so when every project is pinned", async ({ launch }) => {
    const { page } = await launch(PROJECTS);
    for (const n of [2, 3, 4, 5, 6]) await invokeIn(page, "projects:update", `100000000000000${n}`, { pinned: true });
    await expect(page.locator(".projects-results")).toContainText("Every project is pinned");
  });
});

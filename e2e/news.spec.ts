import { expect, expectText, goTo, invokeIn, test } from "./app";
import type { Page } from "@playwright/test";
import { rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

interface Source { id: string; name: string; enabled: boolean; lastError: string | null }
interface Feed { items: { title: string; kind: string; state: string | null }[]; seenAt: number | null }

/** Switches presets on and reads them (from the fixtures). */
async function turnOn(page: Page, ...presets: string[]): Promise<void> {
  for (const preset of presets) await invokeIn(page, "news:source-create", { preset });
  await invokeIn(page, "news:refresh", null);
}

test.describe("news feed", () => {
  test("sources fill the section, the strip, the preview and the attention list", async ({ launch }) => {
    const { page } = await launch("project-ops://open/resources");
    await expectText(page, "no news sources yet");
    await expect(page.locator(".news-strip")).toHaveCount(0);

    await turnOn(page, "github-status", "node-releases", "vite-releases");
    const sources = await invokeIn<Source[]>(page, "news:sources");
    expect(sources.map((s) => s.lastError)).toEqual([null, null, null]);

    // The section lists the open incident first.
    await expectText(page, "incident with webhooks", "incident, open", "github status");
    await expect(page.locator(".resources-news-row").first()).toContainText("Incident with Webhooks");

    // The strip is on every screen and leads with the incident.
    const strip = page.getByRole("region", { name: "News" }).and(page.locator(".news-strip"));
    await expect(strip).toBeVisible();
    await expect(strip.locator(".news-strip-lead")).toHaveText(/incident/i);
    await goTo(page, "Tasks");
    await expect(strip).toBeVisible();

    // The dashboard has the preview and a row in Needs attention; the Resources link carries a danger badge.
    await goTo(page, "Dashboard");
    await expectText(page, "open news", "incident with webhooks");
    await expect(page.locator(".mosaic-cell", { hasText: "Needs attention" })).toContainText("GitHub status");
    const nav = page.getByRole("navigation", { name: "Screens" });
    await expect(nav.locator("[title*='incident']")).toHaveCount(1);
  });

  test("items and sources survive a restart, and a source switched off stops raising attention", async ({ launch, relaunch }) => {
    const first = await launch("project-ops://open/resources");
    await turnOn(first.page, "github-status", "node-releases");
    const before = await invokeIn<Feed>(first.page, "news:items");
    expect(before.items.some((i) => i.kind === "incident" && i.state === "open")).toBe(true);

    const { page } = await relaunch("project-ops://open/resources");
    const after = await invokeIn<Feed>(page, "news:items");
    expect(after.items.map((i) => i.title)).toEqual(before.items.map((i) => i.title));
    await expectText(page, "incident with webhooks");

    const github = (await invokeIn<Source[]>(page, "news:sources")).find((s) => s.name === "GitHub status")!;
    await invokeIn(page, "news:source-update", github.id, { enabled: false });
    await expect.poll(async () => (await invokeIn<Feed>(page, "news:items")).items.some((i) => i.state === "open")).toBe(false);
    await expect(page.locator(".news-strip .news-strip-lead")).toHaveText(/^news$/i);
    await expect(page.locator(".resources-news-row", { hasText: "Incident with Webhooks" })).toHaveCount(0);
  });

  test("an address on this computer or a private network is refused", async ({ launch }) => {
    const { page } = await launch("project-ops://open/resources");
    const attempt = (url: string): Promise<string> =>
      invokeIn(page, "news:source-create", { name: "Local", kind: "rss", url }).then(() => "created", (e: Error) => e.message);
    for (const url of ["https://127.0.0.1/feed.xml", "https://localhost/feed.xml", "https://router.lan/feed.xml", "http://example.com/feed.xml", "https://example.com:8443/feed.xml"]) {
      expect(await attempt(url), url).not.toBe("created");
    }
    expect(await invokeIn<Source[]>(page, "news:sources")).toHaveLength(0);
  });

  test("the strip can be switched off in settings", async ({ launch }) => {
    const { page } = await launch("project-ops://open/tasks");
    await turnOn(page, "node-releases");
    await expect(page.locator(".news-strip")).toBeVisible();
    await invokeIn(page, "settings:set", { newsStrip: false });
    await expect(page.locator(".news-strip")).toHaveCount(0);
  });

  test("a page that makes the parser slow is stopped and the app stays responsive", async ({ launch }) => {
    // 300 KB of unclosed, nested tags: minutes of work for the HTML parser if nothing stops it.
    const file = join(resolve(__dirname, ".."), "tests", "fixtures", "news", "slow.example.org_news");
    writeFileSync(file, "<div>".repeat(60_000));
    try {
      const { page } = await launch("project-ops://open/resources");
      const started = Date.now();
      const test = invokeIn(page, "news:source-test", { name: "Slow", kind: "scrape", url: "https://slow.example.org/news", itemsAt: "div" })
        .then(() => "parsed", (e: Error) => e.message);
      // Main still answers while the parse runs in its worker.
      expect(await invokeIn<Source[]>(page, "news:sources")).toEqual([]);
      expect(Date.now() - started).toBeLessThan(2_000);
      expect(await test).toContain("took too long");
      expect(Date.now() - started).toBeLessThan(12_000);
    } finally {
      rmSync(file, { force: true });
    }
  });
});

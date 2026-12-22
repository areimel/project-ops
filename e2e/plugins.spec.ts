import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { ElectronApplication, Page } from "@playwright/test";
import { expect, expectText, bodyText, invokeIn, messageBoxCount, stubMessageBoxes, test } from "./app";

interface PluginRow { id: string; source: string; enabled: boolean; lastError?: string }

const nav = (page: Page) => page.getByRole("navigation", { name: "Screens" });
const link = (page: Page, name: string) => nav(page).getByRole("button", { name, exact: true });
const toast = (page: Page) => page.locator(".toast-host");
const settingsPage = (page: Page, name: string) => page.getByRole("navigation", { name: "Settings pages" }).getByRole("button", { name, exact: true });
const themeOf = (page: Page) => page.evaluate(() => document.documentElement.dataset.theme);

/** Native accelerators (Ctrl+K, Ctrl+3) belong to the menu, which synthetic page keys never reach: run the menu item that owns it. */
const accelerator = (app: ElectronApplication, key: string): Promise<boolean> =>
  app.evaluate(({ Menu }, k) => {
    const find = (items: Electron.MenuItem[]): Electron.MenuItem | undefined => {
      for (const i of items) {
        if (i.accelerator === k) return i;
        const inner = i.submenu ? find(i.submenu.items) : undefined;
        if (inner) return inner;
      }
      return undefined;
    };
    const item = find(Menu.getApplicationMenu()?.items ?? []);
    item?.click();
    return item !== undefined;
  }, key);

/** Opens the palette from the title bar and types a query. */
const openPalette = async (page: Page, query: string): Promise<void> => {
  await page.locator(".titlebar-palette").click();
  await page.getByRole("combobox", { name: "Search commands" }).fill(query);
};

/** Runs a command from the palette by its label. */
async function palette(page: Page, label: string): Promise<void> {
  await openPalette(page, label);
  await page.getByRole("option", { name: new RegExp(label, "i") }).first().click();
}

test.describe("plugins", () => {
  test.use({ plugins: true });

  test("the theme pack works under Restricted mode", async ({ launch }) => {
    const { app, page } = await launch("project-ops://settings/plugins");
    await stubMessageBoxes(app, "cancel");
    expect(await invokeIn(page, "plugins:state")).toEqual({ restricted: true, safeMode: false });
    await invokeIn(page, "plugins:set-enabled", "theme-pack", true);
    expect(await messageBoxCount(app)).toBe(0);
    await invokeIn(page, "settings:set", { darkTheme: "theme-pack.solarized" });
    await expect.poll(() => themeOf(page)).toBe("theme-pack.solarized");
    await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--bg").trim())).toBe("#00212b");
  });

  test("a code plugin cannot be enabled while Restricted mode is on", async ({ launch }) => {
    const { page } = await launch("project-ops://settings/plugins");
    await expect(invokeIn(page, "plugins:set-enabled", "hello", true)).rejects.toThrow();
    const row = page.getByRole("listitem").filter({ hasText: "The e2e fixture." });
    await expect(row.getByRole("switch", { name: "Enable Hello" })).toBeDisabled();
    await expect(row).toContainText("Turn Restricted mode off to enable plugins that run code.");
  });

  test("Restricted mode off, enable hello, use it, restart", async ({ launch, relaunch }) => {
    const first = await launch("project-ops://settings/plugins");
    const { app, page } = first;
    const restricted = page.getByRole("switch", { name: "Restricted mode" });

    await stubMessageBoxes(app, "cancel");
    await restricted.click();
    await expect.poll(() => messageBoxCount(app)).toBe(1);
    await expect(restricted).toHaveAttribute("aria-checked", "true");

    await stubMessageBoxes(app, "confirm");
    await restricted.click();
    await expect(restricted).toHaveAttribute("aria-checked", "false");

    const before = await messageBoxCount(app);
    await page.getByRole("switch", { name: "Enable Hello" }).click();
    await expect.poll(() => messageBoxCount(app)).toBe(before + 1);
    await expect(link(page, "Hello")).toBeVisible();
    await settingsPage(page, "Hello").click();
    await expectText(page, "Hello settings body");

    await link(page, "Hello").click();
    await expectText(page, "Hello screen", "Saved: null");
    await page.keyboard.press("w");
    await expect(toast(page)).toContainText("Waved");
    await palette(page, "Ping hello");
    await expect(toast(page)).toContainText("Pong");

    await page.getByRole("button", { name: "Save hello" }).click();
    await expectText(page, `Saved: {"greeting":"hi"}`);

    const second = await relaunch("project-ops://open/hello");
    await expectText(second.page, "Hello screen", `Saved: {"greeting":"hi"}`);
  });

  test("a plugin asks the owner's model through ctx.ai", async ({ launch }) => {
    const { app, page } = await launch("project-ops://settings/plugins", { env: { APP_AI_FAKE: "1" } });
    await stubMessageBoxes(app, "confirm");
    await invokeIn(page, "plugins:set-restricted", false);
    await invokeIn(page, "plugins:set-enabled", "hello", true);
    await expect(link(page, "Hello")).toBeVisible();
    await invokeIn(page, "settings:set", { features: { ai: true } });
    await invokeIn(page, "ai:profile-create", { name: "Fake", provider: "openai-compatible", preset: "unsloth", baseUrl: "http://homelab:8000/v1", model: "fake" });

    await link(page, "Hello").click();
    await expectText(page, "AI: available");
    await palette(page, "Hello: ask the model");
    await expect(toast(page)).toContainText("Fake answer to: hello from the plugin");
  });

  test("an enabled data plugin that gains code is switched off, not run", async ({ launch, relaunch, profile }) => {
    const first = await launch("project-ops://settings/plugins");
    await stubMessageBoxes(first.app, "confirm");
    await invokeIn(first.page, "plugins:set-restricted", false);
    await invokeIn(first.page, "plugins:set-enabled", "theme-pack", true);
    expect((await invokeIn<PluginRow[]>(first.page, "plugins:list")).find((p) => p.id === "theme-pack")?.enabled).toBe(true);

    // The folder is edited by hand: the same plugin now declares code.
    const dir = join(profile, "plugins", "theme-pack");
    const manifest = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8")) as Record<string, unknown>;
    writeFileSync(join(dir, "manifest.json"), JSON.stringify({ ...manifest, renderer: "main.js", apiVersion: 1 }));
    writeFileSync(join(dir, "main.js"), "globalThis.__themePackRan = true; export function activate() { globalThis.__themePackRan = true; }\n");

    const { page } = await relaunch("project-ops://settings/plugins");
    const row = (await invokeIn<PluginRow[]>(page, "plugins:list")).find((p) => p.id === "theme-pack");
    expect(row?.enabled).toBe(false);
    expect(row?.lastError).toBe("This plugin now includes code, so it was switched off. Switch it on again to let it run.");
    expect(await page.evaluate(() => (globalThis as { __themePackRan?: boolean }).__themePackRan)).toBeUndefined();
  });

  test("disable removes the screen without a restart", async ({ launch }) => {
    const { app, page } = await launch("project-ops://settings/plugins");
    await stubMessageBoxes(app, "confirm");
    await invokeIn(page, "plugins:set-restricted", false);
    await invokeIn(page, "plugins:set-enabled", "hello", true);
    await expect(link(page, "Hello")).toBeVisible();
    await invokeIn(page, "plugins:set-enabled", "hello", false);
    await expect(link(page, "Hello")).toHaveCount(0);
    await openPalette(page, "Ping hello");
    await expect(page.getByRole("option", { name: /Ping hello/i })).toHaveCount(0);
    await page.keyboard.press("Escape");
    // A link to the removed screen opens the dashboard (a second launch's arguments arrive as "second-instance").
    await link(page, "Projects").click();
    await app.evaluate(({ app: a }) => { a.emit("second-instance", {}, ["electron", "project-ops://open/hello"], process.cwd()); });
    await expect(link(page, "Dashboard")).toHaveAttribute("aria-current", "page");
  });

  test("a deep link to a plugin screen waits for activation", async ({ launch, relaunch }) => {
    const first = await launch("project-ops://settings/plugins");
    await stubMessageBoxes(first.app, "confirm");
    await invokeIn(first.page, "plugins:set-restricted", false);
    await invokeIn(first.page, "plugins:set-enabled", "hello", true);
    // Closing before the plugin has reported that it started would count as a crash while starting.
    await expect(link(first.page, "Hello")).toBeVisible();
    await expectText(first.page, "Started in");
    const { page } = await relaunch("project-ops://open/hello");
    await expectText(page, "Hello screen");
    await expect(link(page, "Hello")).toHaveAttribute("aria-current", "page");
  });

  test("safe mode can switch every plugin off and keeps their data", async ({ launch, relaunch }) => {
    const first = await launch("project-ops://settings/plugins");
    await stubMessageBoxes(first.app, "confirm");
    await invokeIn(first.page, "plugins:set-restricted", false);
    await invokeIn(first.page, "plugins:set-enabled", "hello", true);
    await expect(link(first.page, "Hello")).toBeVisible();
    await expectText(first.page, "Started in");
    await invokeIn(first.page, "plugins:data-set", "hello", { greeting: "kept" });

    const safe = await relaunch("project-ops://settings/plugins", { args: ["--safe-mode"] });
    await expectText(safe.page, "You can switch every plugin off here");
    await safe.page.getByRole("button", { name: "Switch every plugin off" }).click();
    await expect(toast(safe.page)).toContainText("switched off");

    const { page } = await relaunch("project-ops://settings/plugins");
    const hello = (await invokeIn<PluginRow[]>(page, "plugins:list")).find((p) => p.id === "hello");
    expect(hello?.enabled).toBe(false);
    await expect(link(page, "Hello")).toHaveCount(0);
    expect(await invokeIn(page, "plugins:data-get", "hello")).toEqual({ greeting: "kept" });
  });

  test("safe mode loads nothing", async ({ launch, relaunch }) => {
    const first = await launch("project-ops://settings/plugins");
    await stubMessageBoxes(first.app, "confirm");
    await invokeIn(first.page, "plugins:set-restricted", false);
    await invokeIn(first.page, "plugins:set-enabled", "hello", true);
    await expect(link(first.page, "Hello")).toBeVisible();
    await invokeIn(first.page, "plugins:set-enabled", "theme-pack", true);
    await invokeIn(first.page, "settings:set", { darkTheme: "theme-pack.solarized" });
    await expect.poll(() => themeOf(first.page)).toBe("theme-pack.solarized");

    for (const opts of [{ args: ["--safe-mode"] }, { env: { APP_SAFE_MODE: "1" } }]) {
      const { page } = await relaunch("project-ops://settings/plugins", opts);
      await expectText(page, "Safe mode is on for this run");
      await expect(link(page, "Hello")).toHaveCount(0);
      expect(await themeOf(page)).not.toBe("theme-pack.solarized");
      expect(await invokeIn(page, "plugins:list")).toEqual([]);
    }
  });
});

test.describe("community install", () => {
  test.use({ plugins: false });

  test("install from the community list", async ({ launch }) => {
    const { app, page } = await launch("project-ops://settings/plugins");
    await stubMessageBoxes(app, "confirm");
    await invokeIn(page, "settings:set", { features: { "community-plugins": true } });
    await page.getByRole("button", { name: "Browse community plugins" }).click();
    const dialog = page.getByRole("dialog", { name: "Community plugins" });
    const row = dialog.getByRole("listitem").filter({ hasText: "Theme pack" });
    await row.getByRole("button", { name: "Install" }).click();
    await expect(row.getByRole("button", { name: "Installed" })).toBeVisible();
    const list = await invokeIn<PluginRow[]>(page, "plugins:list");
    expect(list.find((p) => p.id === "theme-pack")?.source).toBe("community");
  });
});

test.describe("feature flags", () => {
  test("turning features off hides screens and keeps their data", async ({ launch }) => {
    const { app, page } = await launch();
    const names = () => nav(page).getByRole("button").evaluateAll((els) => els.map((e) => (e.getAttribute("aria-label") ?? e.textContent ?? "").trim().replace(/\d+$/, "").trim()));
    const original = await names();
    expect(original.slice(0, 4)).toEqual(["Dashboard", "Projects", "Tasks", "Resources"]);
    await expectText(page, "overdue");
    await expect(page.locator(".dashboard-feed")).toHaveCount(1);

    await invokeIn(page, "settings:set", { features: { tasks: false } });
    await expect(link(page, "Tasks")).toHaveCount(0);
    await expect(page.locator(".dashboard-feed")).toHaveCount(0);
    expect(await bodyText(page)).not.toContain("overdue");
    expect(await invokeIn<unknown[]>(page, "tasks:list")).toHaveLength(7);

    // Ctrl+3 is now the third screen: Resources.
    expect(await accelerator(app, "CmdOrCtrl+3")).toBe(true);
    await expect(link(page, "Resources")).toHaveAttribute("aria-current", "page");

    // Settings > Features: News needs Resources.
    await invokeIn(page, "settings:set", { features: { tasks: false, resources: false } });
    await expect(link(page, "Dashboard")).toHaveAttribute("aria-current", "page");
    await expect(link(page, "Resources")).toHaveCount(0);
    await page.getByRole("button", { name: /^open settings/i }).click();
    await settingsPage(page, "Features").click();
    const news = page.getByRole("switch", { name: "News", exact: true });
    await expect(news).toBeDisabled();
    await expect(news).toHaveAttribute("aria-checked", "false");

    await invokeIn(page, "settings:set", { features: { tasks: true, resources: true } });
    await expect.poll(names).toEqual(original);
    expect(await invokeIn<unknown[]>(page, "tasks:list")).toHaveLength(7);
  });
});

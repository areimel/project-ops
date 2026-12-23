import type { Locator, Page } from "@playwright/test";
import { AI_ADDRESS_MESSAGES } from "../shared/ai/address";
import { expect, expectText, invokeIn, test, type LaunchOptions } from "./app";

// Every model call goes to the deterministic stand-in (electron/features/ai/aiFake.ts); news comes from the fixtures.
const AI: LaunchOptions = { env: { APP_AI_FAKE: "1" } };

const PROFILE = { name: "Homelab", provider: "openai-compatible", preset: "unsloth", baseUrl: "http://homelab:8000/v1", model: "fake" };

const link = (page: Page, name: string) => page.getByRole("navigation", { name: "Screens" }).getByRole("button", { name, exact: true });
const settingsPage = (page: Page, name: string) => page.getByRole("navigation", { name: "Settings pages" }).getByRole("button", { name, exact: true });
const featureSwitch = (page: Page, name: string) => page.getByRole("switch", { name, exact: true });
const profileList = (page: Page) => page.getByRole("list", { name: "AI profiles" }).getByRole("listitem");
const openSettings = (page: Page) => page.getByRole("button", { name: /^open settings/i }).click();

async function toggle(sw: Locator, on: boolean): Promise<void> {
  await sw.click();
  await expect(sw).toHaveAttribute("aria-checked", String(on));
}

/** Features by IPC, which replaces the stored overrides: name every one that must be on. */
const features = (page: Page, ...ids: string[]) =>
  invokeIn(page, "settings:set", { features: Object.fromEntries(ids.map((id) => [id, true])) });

/** GitHub's status page: its saved answer holds one open incident, which every recency rule keeps. */
async function readGitHubStatus(page: Page): Promise<void> {
  await invokeIn(page, "news:source-create", { preset: "github-status" });
  await invokeIn(page, "news:refresh", null);
}

const INCIDENT = "Incident with Webhooks";
const newsRow = (page: Page) => page.getByRole("list", { name: "News items" }).getByRole("listitem").filter({ hasText: INCIDENT });

test.describe("ai", () => {
  test("with the features off there is no chat, no AI page and nothing from the news agent", async ({ launch }) => {
    const { page } = await launch("project-ops://open/resources", AI);
    await readGitHubStatus(page);
    await expect(newsRow(page)).toBeVisible();
    await expect(link(page, "Chat")).toHaveCount(0);
    await expect(page.getByRole("region", { name: "Daily report" })).toHaveCount(0);
    await expect(page.locator(".resources-news-importance")).toHaveCount(0);
    await expect(page.getByRole("button", { name: /^Research:/ })).toHaveCount(0);

    await openSettings(page);
    await expect(settingsPage(page, "Features")).toBeVisible();
    await expect(settingsPage(page, "AI")).toHaveCount(0);
  });

  test("a profile is added, tested, edited, kept across a restart and removed", async ({ launch, relaunch }) => {
    const { page } = await launch("project-ops://settings/features", AI);
    await expect(settingsPage(page, "AI")).toHaveCount(0);
    await toggle(featureSwitch(page, "AI"), true);
    await settingsPage(page, "AI").click();
    await expectText(page, "No profiles yet");

    await page.getByRole("button", { name: "Add profile" }).click();
    const add = page.getByRole("dialog", { name: "Add a profile" });
    await add.getByRole("button", { name: /Preset/ }).click();
    await page.getByRole("option", { name: "Unsloth Studio" }).click();
    await add.getByLabel("Name", { exact: true }).fill("Homelab");
    await add.getByLabel("Server address").fill(PROFILE.baseUrl);
    await add.getByLabel("Model", { exact: true }).fill(PROFILE.model);
    await add.getByRole("button", { name: "Add profile" }).click();
    await expect(add).toHaveCount(0);
    await expect(profileList(page)).toHaveCount(1);
    await expect(profileList(page)).toContainText("Homelab");
    await expect(profileList(page)).toContainText("fake");
    await expect(profileList(page)).toContainText("homelab:8000");

    await profileList(page).getByRole("button", { name: "Test" }).click();
    await expect(profileList(page).getByRole("status")).toContainText("Fake answer to:");

    await profileList(page).getByRole("button", { name: "Edit" }).click();
    const edit = page.getByRole("dialog", { name: "Edit profile" });
    await edit.getByLabel("Name", { exact: true }).fill("Attic box");
    await edit.getByRole("button", { name: "Save changes" }).click();
    await expect(edit).toHaveCount(0);
    await expect(profileList(page)).toContainText("Attic box");

    const second = await relaunch("project-ops://settings/ai", AI);
    await expect(profileList(second.page)).toContainText("Attic box");
    await profileList(second.page).getByRole("button", { name: "Remove" }).click();
    const confirm = second.page.getByRole("dialog", { name: "Remove Attic box?" });
    await confirm.getByRole("button", { name: "Remove" }).click();
    await expectText(second.page, "No profiles yet");
    expect(await invokeIn<unknown[]>(second.page, "ai:profiles")).toEqual([]);
  });

  test("plain http to a public server is refused", async ({ launch }) => {
    const { page } = await launch("project-ops://settings/features", AI);
    await features(page, "ai");
    await settingsPage(page, "AI").click();
    await page.getByRole("button", { name: "Add profile" }).click();
    const add = page.getByRole("dialog", { name: "Add a profile" });
    await add.getByLabel("Name", { exact: true }).fill("Public");
    await add.getByLabel("Model", { exact: true }).fill("fake");
    await add.getByLabel("Server address").fill("http://api.example.com/v1");
    await expect(add).toContainText(AI_ADDRESS_MESSAGES.clear);
    await expect(add.getByRole("button", { name: "Add profile" })).toBeDisabled();
    // Main refuses it too, whatever the page does.
    await expect(invokeIn(page, "ai:profile-create", { ...PROFILE, baseUrl: "http://api.example.com/v1" })).rejects.toThrow(AI_ADDRESS_MESSAGES.clear);
    expect(await invokeIn<unknown[]>(page, "ai:profiles")).toEqual([]);

    await add.getByLabel("Server address").fill("https://api.example.com/v1");
    await expect(add).not.toContainText(AI_ADDRESS_MESSAGES.clear);
    await expect(add.getByRole("button", { name: "Add profile" })).toBeEnabled();
  });

  test("chat answers, looks up projects, keeps the conversation, renames and removes it", async ({ launch, relaunch }) => {
    const { page } = await launch("project-ops://settings/features", AI);
    await expect(link(page, "Chat")).toHaveCount(0);
    await toggle(featureSwitch(page, "AI"), true);
    await toggle(featureSwitch(page, "AI chat"), true);
    await invokeIn(page, "ai:profile-create", PROFILE);
    await link(page, "Chat").click();

    await expectText(page, "Ask about your work");
    await expect(page.getByRole("button", { name: "What needs my attention today?" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Summarise my overdue tasks" })).toBeVisible();

    // Every text the log shows on the way, to see that the answer arrives in pieces.
    await page.evaluate(() => {
      const seen: string[] = [];
      (window as unknown as { __seen: string[] }).__seen = seen;
      new MutationObserver(() => {
        const text = document.querySelector('[aria-label="Messages"]')?.textContent ?? "";
        const at = text.indexOf("Fake");
        if (at >= 0 && seen.at(-1) !== text.slice(at)) seen.push(text.slice(at));
      }).observe(document.body, { subtree: true, childList: true, characterData: true });
    });
    const question = "Good morning, how are you today";
    const box = page.getByRole("textbox", { name: "Message" });
    await box.fill(question);
    await box.press("Enter");
    const log = page.getByLabel("Messages", { exact: true });
    await expect(log).toContainText(question);
    await expect(log).toContainText(`Fake answer to: ${question}`);
    const seen = await page.evaluate(() => (window as unknown as { __seen: string[] }).__seen);
    expect(seen.length, "the answer grew in steps").toBeGreaterThan(2);
    await expect(box).toHaveValue("");
    // The whole text can be on screen before the stream has ended; until then Enter sends nothing.
    await expect(page.getByRole("button", { name: "Send", exact: true })).toBeVisible();

    const list = page.getByRole("navigation", { name: "Conversations" });
    await expect(list.getByRole("listitem")).toHaveCount(1);
    await expect(list.locator(".chat-row-title")).toHaveText(question);

    await box.fill("Which of my projects need work?");
    await box.press("Enter");
    await expect(log.getByRole("button", { name: /Looked up projects/ })).toBeVisible();
    await expect(log).toContainText("Fake answer to: Which of my projects need work?");

    const id = (await invokeIn<{ id: string }[]>(page, "ai:conversations"))[0].id;
    const stored = () => invokeIn<{ messages: unknown[] }>(page, "ai:conversation-get", id).then((c) => c.messages.length);
    await expect.poll(stored).toBe(4);

    const second = await relaunch("project-ops://open/chat", AI);
    const again = second.page.getByRole("navigation", { name: "Conversations" });
    await again.locator(".chat-row-open").filter({ hasText: question }).click();
    const kept = second.page.getByLabel("Messages", { exact: true });
    await expect(kept).toContainText(`Fake answer to: ${question}`);
    await expect(kept).toContainText("Fake answer to: Which of my projects need work?");
    await expect(kept.getByRole("button", { name: /Looked up projects/ })).toBeVisible();

    await again.getByRole("listitem").hover();
    await again.getByRole("button", { name: `Rename ${question}` }).click();
    const name = again.getByRole("textbox", { name: "Conversation name" });
    await name.fill("Morning notes");
    await name.press("Enter");
    await expect(again.locator(".chat-row-title")).toHaveText("Morning notes");
    await expect(second.page.getByRole("heading", { level: 1, name: "Morning notes" })).toBeVisible();

    await again.getByRole("listitem").hover();
    await again.getByRole("button", { name: "Remove Morning notes" }).click();
    await second.page.getByRole("dialog", { name: "Remove this conversation?" }).getByRole("button", { name: "Remove" }).click();
    await expect(again.getByRole("listitem")).toHaveCount(0);
    await expectText(second.page, "Ask about your work");
    expect(await invokeIn<unknown[]>(second.page, "ai:conversations")).toEqual([]);
  });

  test("chat without a profile leads to Settings > AI", async ({ launch }) => {
    const { page } = await launch("project-ops://settings/general", AI);
    await features(page, "ai", "ai-chat");
    await link(page, "Chat").click();
    await expectText(page, "Set up a model");
    await expect(page.getByRole("textbox", { name: "Message" })).toHaveCount(0);
    await page.getByRole("button", { name: "Open AI settings" }).click();
    await expect(settingsPage(page, "AI")).toHaveAttribute("aria-current", /page|true/);
    await expectText(page, "No profiles yet");
  });

  test("the news agent scores items, writes a report and researches a story", async ({ launch }) => {
    const { page } = await launch("project-ops://open/resources", AI);
    await features(page, "ai", "ai-news");
    await invokeIn(page, "ai:profile-create", PROFILE);
    await readGitHubStatus(page);

    await expect.poll(() => invokeIn<{ importance: string }[]>(page, "ai:news-assessments").then((a) => a.map((x) => x.importance)))
      .toContain("alert");
    await expect(newsRow(page).locator(".resources-news-importance")).toContainText("Alert");

    const report = page.getByRole("region", { name: "Daily report" });
    await report.getByRole("button", { name: "Write one now" }).click();
    await expect(report.locator(".resources-news-report-lead")).toContainText(INCIDENT);
    await expect(report).toContainText("Needs attention");
    await expect(report).toContainText("Written by Homelab (fake)");
    const stored = () => invokeIn<{ createdAt: number; overview: string } | null>(page, "ai:news-report");
    const first = await stored();
    expect(first?.overview).toContain(INCIDENT);
    await report.getByRole("button", { name: "Write again" }).click();
    await expect.poll(async () => (await stored())!.createdAt).toBeGreaterThan(first!.createdAt);

    await newsRow(page).getByRole("button", { name: `Research: ${INCIDENT}` }).click();
    const dialog = page.getByRole("dialog", { name: INCIDENT });
    await expect(dialog.locator(".resources-news-research-brief")).toContainText("Fake answer to:");
    await expect(dialog.getByRole("status").filter({ hasText: "Written by a model" })).toBeVisible();
    const sources = dialog.getByRole("region", { name: "Sources" });
    await expect(sources.getByRole("listitem").first()).toContainText(`[1]`);
    await expect(sources).toContainText(`${INCIDENT} (GitHub status feed)`);
    await dialog.getByRole("button", { name: "Close" }).click();
    await expect(dialog).toHaveCount(0);
  });

  test("switching AI off hides it all and keeps the profile", async ({ launch }) => {
    const { page } = await launch("project-ops://settings/features", AI);
    await toggle(featureSwitch(page, "AI"), true);
    await toggle(featureSwitch(page, "AI chat"), true);
    await invokeIn(page, "ai:profile-create", PROFILE);
    await expect(link(page, "Chat")).toBeVisible();
    await expect(settingsPage(page, "AI")).toBeVisible();

    await toggle(featureSwitch(page, "AI"), false);
    await expect(link(page, "Chat")).toHaveCount(0);
    await expect(settingsPage(page, "AI")).toHaveCount(0);
    await expect(featureSwitch(page, "AI chat")).toBeDisabled();

    await toggle(featureSwitch(page, "AI"), true);
    await expect(link(page, "Chat")).toBeVisible();
    await settingsPage(page, "AI").click();
    await expect(profileList(page)).toContainText("Homelab");
  });
});

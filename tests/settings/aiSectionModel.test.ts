import { describe, expect, it } from "vitest";
import {
  addDisabledReason, HOUR_OPTIONS, hostText, profileRows, roleChoice, visibleRoles, withRole,
} from "../../renderer/settings/aiSectionModel";
import { AI_PROFILE_MESSAGES, type AiProfileView } from "../../shared/ai/profiles";

const profile = (id: string, over: Partial<AiProfileView> = {}): AiProfileView => ({
  id, name: id, provider: "openai-compatible", preset: "ollama", baseUrl: "http://homelab:11434/v1", model: "m",
  temperature: null, maxOutputTokens: null, hasKey: false, ...over,
});
const A = "a".repeat(16), B = "b".repeat(16);

describe("profileRows", () => {
  it("marks the default: the chosen one, else the first", () => {
    const list = [profile(A), profile(B)];
    expect(profileRows(list, null).map((r) => r.isDefault)).toEqual([true, false]);
    expect(profileRows(list, B).map((r) => r.isDefault)).toEqual([false, true]);
    expect(profileRows(list, "gone").map((r) => r.isDefault)).toEqual([true, false]);
  });
  it("names the provider and host, and says when a needed key is missing", () => {
    const [local, hosted, custom] = profileRows([
      profile(A), profile(B, { provider: "anthropic", preset: "anthropic", baseUrl: "" }), profile("c", { preset: "custom" }),
    ], null);
    expect(local).toMatchObject({ provider: "Ollama", host: "homelab:11434", missingKey: false });
    expect(hosted).toMatchObject({ provider: "Anthropic", host: hostText(""), missingKey: true });
    expect(custom.provider).toBe("OpenAI-compatible");
    expect(profileRows([profile(A, { provider: "openai", preset: "" })], null)[0].missingKey).toBe(true);
  });
});

describe("addDisabledReason", () => {
  it("is set at the limit", () => {
    expect(addDisabledReason(19)).toBeNull();
    expect(addDisabledReason(20)).toBe(AI_PROFILE_MESSAGES.full);
  });
});

describe("roles", () => {
  it("hides the jobs of features that are off", () => {
    expect(visibleRoles({ chat: false, news: false }).map((r) => r.id)).toEqual(["plugins"]);
    expect(visibleRoles({ chat: true, news: true }).map((r) => r.id)).toEqual(["chat", "news-triage", "news-report", "news-research", "plugins"]);
  });
  it("offers the default, naming what it resolves to", () => {
    const list = [profile(A), profile(B)];
    expect(roleChoice("chat", {}, B, list)).toMatchObject({ selected: "", label: `Default profile (${B})` });
    expect(roleChoice("chat", { chat: A }, B, list)).toMatchObject({ selected: A, label: A });
    expect(roleChoice("chat", { chat: "gone" }, null, list).selected).toBe("");
    expect(roleChoice("chat", {}, null, []).label).toBe("Default profile");
  });
  it("sets and clears one job", () => {
    expect(withRole({ chat: A }, "plugins", B)).toEqual({ chat: A, plugins: B });
    expect(withRole({ chat: A, plugins: B }, "chat", "")).toEqual({ plugins: B });
  });
});

describe("HOUR_OPTIONS", () => {
  it("covers the day", () => {
    expect(HOUR_OPTIONS).toHaveLength(24);
    expect(HOUR_OPTIONS[7]).toEqual({ value: 7, label: "07:00" });
  });
});

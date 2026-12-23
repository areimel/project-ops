import { describe, expect, it } from "vitest";
import { draftOf, draftPatch, draftProblems, keyChange, keyNeedsReentry, newDraft, withPreset } from "../../renderer/settings/aiProfileDraft";
import { AI_PROFILE_MESSAGES, type AiProfileView } from "../../shared/ai/profiles";

const view: AiProfileView = {
  id: "0123456789abcdef", name: "Home", provider: "openai-compatible", preset: "unsloth", baseUrl: "http://homelab:8000/v1",
  model: "qwen", temperature: null, maxOutputTokens: null, hasKey: true,
};
const claude: AiProfileView = { ...view, name: "Claude", provider: "anthropic", preset: "anthropic", baseUrl: "" };

describe("newDraft and withPreset", () => {
  it("starts from a preset", () => {
    expect(newDraft()).toMatchObject({ preset: "unsloth", provider: "openai-compatible", baseUrl: "http://localhost:8000/v1", model: "" });
  });
  it("keeps the name and settings, and drops the model and key", () => {
    const d = withPreset({ ...newDraft(), name: "Mine", model: "m", key: "secret123", temperature: "1" }, "anthropic");
    expect(d).toMatchObject({ provider: "anthropic", baseUrl: "", name: "Mine", temperature: "1", model: "", key: "" });
  });
});

describe("draftProblems", () => {
  it("is null for a usable draft", () => {
    expect(draftProblems(draftOf(view))).toBeNull();
    expect(draftProblems(draftOf(claude))).toBeNull();
  });
  it("maps the shared messages to their fields", () => {
    const p = draftProblems({ ...draftOf(view), name: " ", model: "", baseUrl: "", temperature: "hot", maxOutputTokens: "1.5" });
    expect(p).toEqual({
      name: AI_PROFILE_MESSAGES.name, model: AI_PROFILE_MESSAGES.model, address: AI_PROFILE_MESSAGES.address,
      temperature: AI_PROFILE_MESSAGES.temperature, maxOutputTokens: AI_PROFILE_MESSAGES.maxOutputTokens,
    });
  });
  it("refuses plain http on the internet", () => {
    expect(draftProblems({ ...draftOf(claude), baseUrl: "http://example.com/v1" })?.address).toBeDefined();
  });
});

describe("draftPatch", () => {
  it("sends every field with the provider for a new profile", () => {
    expect(draftPatch(null, { ...newDraft("ollama"), name: "O", model: "qwen3:8b", temperature: "0,5" })).toEqual({
      name: "O", preset: "ollama", provider: "openai-compatible", baseUrl: "http://localhost:11434/v1", model: "qwen3:8b",
      temperature: 0.5, maxOutputTokens: null,
    });
  });
  it("sends only what changed", () => {
    expect(draftPatch(view, draftOf(view))).toBeNull();
    expect(draftPatch(view, { ...draftOf(view), baseUrl: "http://homelab:8000/v1/" })).toBeNull();
    expect(draftPatch(view, { ...draftOf(view), model: "other", maxOutputTokens: "100" })).toEqual({ model: "other", maxOutputTokens: 100 });
  });
});

describe("the saved key", () => {
  const moved = { ...draftOf(view), baseUrl: "http://homelab:9000/v1" };
  it("must be entered again when the address origin changes", () => {
    expect(keyNeedsReentry(view, moved)).toBe(true);
    expect(keyNeedsReentry(view, { ...draftOf(view), baseUrl: "https://homelab:8000/v1" })).toBe(true);
    expect(keyNeedsReentry(claude, { ...draftOf(claude), baseUrl: "https://proxy.example.com" })).toBe(true);
    expect(keyNeedsReentry({ ...view, provider: "anthropic" }, { ...draftOf(view), provider: "anthropic", baseUrl: "" })).toBe(true);
  });
  it("stays for a new path, an unusable address, a new profile or a profile without a key", () => {
    expect(keyNeedsReentry(view, { ...draftOf(view), baseUrl: "http://homelab:8000/v2" })).toBe(false);
    expect(keyNeedsReentry(view, { ...draftOf(view), baseUrl: "not an address" })).toBe(false);
    expect(keyNeedsReentry(null, moved)).toBe(false);
    expect(keyNeedsReentry({ ...view, hasKey: false }, moved)).toBe(false);
  });
  it("is sent only when typed, or removed when asked", () => {
    expect(keyChange(view, draftOf(view), false)).toBeUndefined();
    expect(keyChange(view, { ...draftOf(view), key: " sk-1 " }, false)).toBe("sk-1");
    expect(keyChange(view, draftOf(view), true)).toBeNull();
    expect(keyChange(view, moved, true)).toBeUndefined();
    expect(keyChange(view, { ...moved, key: "sk-2" }, true)).toBe("sk-2");
    expect(keyChange(null, { ...newDraft(), key: "sk-3" }, false)).toBe("sk-3");
  });
});

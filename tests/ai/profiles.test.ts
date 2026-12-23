import { describe, expect, it } from "vitest";
import { AI_ADDRESS_MESSAGES } from "../../shared/ai/address";
import {
  AI_PRESETS, AI_PROFILE_MESSAGES, aiPreset, aiProfilePatchProblem, healAiProfile, healAiProfilePatch, toAiProfileView,
} from "../../shared/ai/profiles";

const good = { name: "Home", provider: "openai-compatible", baseUrl: "http://homelab:8000/v1/", model: "qwen" };

describe("healAiProfile", () => {
  it("keeps a good record and fills the rest", () => {
    expect(healAiProfile(good)).toEqual({
      name: "Home", provider: "openai-compatible", preset: "", baseUrl: "http://homelab:8000/v1", model: "qwen",
      temperature: null, maxOutputTokens: null,
    });
  });

  it("lets a hosted provider have no address", () => {
    expect(healAiProfile({ name: "C", provider: "anthropic", model: "m" })?.baseUrl).toBe("");
  });

  it("refuses an unusable record", () => {
    for (const bad of [
      null, { ...good, name: " " }, { ...good, model: "" }, { ...good, provider: "x" },
      { ...good, baseUrl: "" }, { ...good, baseUrl: "http://example.com" },
    ]) expect(healAiProfile(bad)).toBeNull();
  });

  it("drops settings out of range", () => {
    const healed = healAiProfile({ ...good, temperature: 9, maxOutputTokens: 1.5, preset: "nope" });
    expect([healed?.temperature, healed?.maxOutputTokens, healed?.preset]).toEqual([null, null, ""]);
  });

  it("takes every preset", () => {
    for (const p of AI_PRESETS) {
      const record = { name: p.name, provider: p.provider, preset: p.id, baseUrl: p.baseUrl, model: p.modelHint };
      if (p.id === "custom") expect(healAiProfile(record)).toBeNull();   // the owner types the address
      else expect(healAiProfile(record)).toMatchObject({ preset: p.id, baseUrl: p.baseUrl });
      expect(aiPreset(p.id)).toBe(p);
    }
  });
});

describe("healAiProfilePatch", () => {
  it("keeps valid keys and drops the rest", () => {
    expect(healAiProfilePatch({ name: " New ", model: "", baseUrl: "ftp://x", temperature: 0.555, maxOutputTokens: null, key: "k", hasKey: true }))
      .toEqual({ name: "New", temperature: 0.56, maxOutputTokens: null });
    expect(healAiProfilePatch({ baseUrl: "" })).toEqual({ baseUrl: "" });
    expect(healAiProfilePatch(5)).toEqual({});
  });
});

describe("aiProfilePatchProblem", () => {
  it("wants name, provider, model and, for openai-compatible, an address on create", () => {
    expect(aiProfilePatchProblem(good, true)).toBeNull();
    expect(aiProfilePatchProblem({}, true)).toBe(AI_PROFILE_MESSAGES.name);
    expect(aiProfilePatchProblem({ name: "a" }, true)).toBe(AI_PROFILE_MESSAGES.provider);
    expect(aiProfilePatchProblem({ name: "a", provider: "openai" }, true)).toBe(AI_PROFILE_MESSAGES.model);
    expect(aiProfilePatchProblem({ name: "a", provider: "openai", model: "m" }, true)).toBeNull();
    expect(aiProfilePatchProblem({ ...good, baseUrl: undefined }, true)).not.toBeNull();
    expect(aiProfilePatchProblem({ name: "a", provider: "openai-compatible", model: "m" }, true)).toBe(AI_PROFILE_MESSAGES.address);
  });

  it("checks only what an edit sends", () => {
    expect(aiProfilePatchProblem({}, false, "openai-compatible")).toBeNull();
    expect(aiProfilePatchProblem({ baseUrl: "" }, false, "openai-compatible")).toBe(AI_PROFILE_MESSAGES.address);
    expect(aiProfilePatchProblem({ baseUrl: "" }, false, "openai")).toBeNull();
    expect(aiProfilePatchProblem({ baseUrl: "http://example.com" }, false, "openai")).toBe(AI_ADDRESS_MESSAGES.clear);
    expect(aiProfilePatchProblem({ temperature: 3 }, false)).toBe(AI_PROFILE_MESSAGES.temperature);
    expect(aiProfilePatchProblem({ maxOutputTokens: 0 }, false)).toBe(AI_PROFILE_MESSAGES.maxOutputTokens);
  });
});

describe("toAiProfileView", () => {
  it("says hasKey and carries nothing extra", () => {
    const record = { id: "1000000000000001", createdAt: 1, updatedAt: 2, ...healAiProfile(good)!, secret: "x" };
    const view = toAiProfileView(record, true);
    expect(view.hasKey).toBe(true);
    expect(Object.keys(view)).not.toContain("secret");
    expect(Object.keys(view)).not.toContain("createdAt");
  });
});

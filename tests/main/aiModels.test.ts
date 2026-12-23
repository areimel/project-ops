import { generateText } from "ai";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { PROVIDER_HOSTS, type AiTarget } from "../../electron/features/ai/aiCore";
import { modelFor } from "../../electron/features/ai/aiModels";
import type { AiProvider } from "../../shared/ai/profiles";

const sent = vi.hoisted(() => [] as { url: string; init: RequestInit }[]);
vi.mock("electron", () => ({
  app: { isPackaged: false },
  net: { fetch: async (url: string, init: RequestInit) => { sent.push({ url, init }); return new Response("{}", { status: 401 }); } },
}));
vi.mock("../../electron/features/logger", () => ({ log: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));

const target = (provider: AiProvider, baseUrl: string, key: string | null): AiTarget => ({
  key,
  profile: {
    id: "1000000000000001", createdAt: 0, updatedAt: 0, name: "t", provider, preset: "", baseUrl, model: "m",
    temperature: null, maxOutputTokens: null,
  },
});
const ask = async (t: AiTarget) => {
  sent.length = 0;
  await expect(generateText({ model: modelFor(t), prompt: "hi", maxRetries: 0 })).rejects.toMatchObject({ statusCode: 401 });
  return { url: new URL(sent[0].url), headers: JSON.stringify([...new Headers(sent[0].init.headers)]), init: sent[0].init };
};

// The shell's own settings for these providers must never be used.
const ENV = [
  "OPENAI_API_KEY", "OPENAI_BASE_URL", "ANTHROPIC_API_KEY", "ANTHROPIC_BASE_URL", "GOOGLE_GENERATIVE_AI_API_KEY",
];
beforeAll(() => { for (const name of ENV) vi.stubEnv(name, "https://from-env.example.com"); vi.stubEnv("APP_AI_FAKE", ""); });
afterAll(() => vi.unstubAllEnvs());

describe("modelFor", () => {
  it.each(["anthropic", "openai", "google"] as const)("asks %s on its own host with the profile's key", async (provider) => {
    const { url, headers, init } = await ask(target(provider, "", "profile-key-1"));
    expect(url.host).toBe(PROVIDER_HOSTS[provider]);
    expect(headers).toContain("profile-key-1");
    expect(headers).not.toContain("from-env");
    expect(init).toMatchObject({ redirect: "error", credentials: "omit", referrerPolicy: "no-referrer" });
  });

  it("asks an OpenAI-compatible server at its address, with no key when there is none", async () => {
    const { url, headers } = await ask(target("openai-compatible", "http://homelab:8000/v1", null));
    expect(url.href).toBe("http://homelab:8000/v1/chat/completions");
    expect(headers.toLowerCase()).not.toContain("authorization");
  });

  it("sends no key from the shell for a hosted provider without one", async () => {
    const { headers } = await ask(target("anthropic", "", null));
    expect(headers).not.toContain("from-env");
  });

  it("gives the stand-in when APP_AI_FAKE is set", () => {
    vi.stubEnv("APP_AI_FAKE", "1");
    expect(modelFor(target("openai", "", null))).toMatchObject({ provider: "fake" });
    vi.stubEnv("APP_AI_FAKE", "");
  });
});

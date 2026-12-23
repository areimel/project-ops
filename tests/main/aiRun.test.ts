import { APICallError } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { AI_ERROR_TEXT, type AiTarget } from "../../electron/features/ai/aiCore";
import { fakeJson, fakeModel } from "../../electron/features/ai/aiFake";
import {
  finishStream, generateWith, invalidateAi, objectWith, registerStream, stopStream, streamWith,
} from "../../electron/features/ai/aiRun";
import { isSuperseded } from "../../shared/superseded";

const current = vi.hoisted(() => ({ model: null as unknown }));
vi.mock("../../electron/features/ai/aiModels", () => ({ modelFor: () => current.model }));
vi.mock("../../electron/features/logger", () => ({ log: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));

const target: AiTarget = {
  key: "secret-key-123",
  profile: {
    id: "1000000000000001", createdAt: 0, updatedAt: 0, name: "Test", provider: "openai-compatible", preset: "",
    baseUrl: "http://homelab:8000/v1", model: "m", temperature: null, maxOutputTokens: null,
  },
};

const refused = (statusCode: number, message = "no"): APICallError =>
  new APICallError({ message, url: "http://homelab:8000/v1", requestBodyValues: {}, statusCode, isRetryable: false });

beforeEach(() => { current.model = fakeModel({ delayMs: 0 }); });

describe("generateWith and objectWith", () => {
  it("returns the text and the object", async () => {
    await expect(generateWith(target, { prompt: "hi" })).resolves.toBe("Fake answer to: hi");
    await expect(objectWith(target, { prompt: fakeJson({ n: 1 }), schema: z.object({ n: z.number() }) })).resolves.toEqual({ n: 1 });
  });

  it("fails with an owner-readable error that holds no key", async () => {
    current.model = new MockLanguageModelV4({ doGenerate: async () => { throw refused(401); } });
    await expect(generateWith(target, { prompt: "hi" })).rejects.toThrow(AI_ERROR_TEXT.key);
    current.model = new MockLanguageModelV4({ doGenerate: async () => { throw refused(400, "bad secret-key-123"); } });
    await expect(generateWith(target, { prompt: "hi" })).rejects.toThrow("failed: bad (key)");
  });

  it("falls back to a plain call when the server takes no response format", async () => {
    current.model = new MockLanguageModelV4({
      doGenerate: async (o) => {
        if (o.responseFormat?.type === "json") throw refused(400);
        return {
          content: [{ type: "text", text: 'Sure: {"n":2}' }], finishReason: { unified: "stop", raw: undefined }, warnings: [],
          usage: { inputTokens: { total: 1, noCache: 1, cacheRead: undefined, cacheWrite: undefined }, outputTokens: { total: 1, text: 1, reasoning: undefined } },
        };
      },
    });
    await expect(objectWith(target, { prompt: "n?", schema: z.object({ n: z.number() }) })).resolves.toEqual({ n: 2 });
  });

  it("says so when neither call gives the object", async () => {
    await expect(objectWith(target, { prompt: "n?", schema: z.object({ n: z.number() }) })).rejects.toThrow(AI_ERROR_TEXT.object);
  });

  it("reports a stop and an invalidation apart", async () => {
    const stop = new AbortController();
    stop.abort();
    await expect(generateWith(target, { prompt: "hi", signal: stop.signal })).rejects.toThrow(AI_ERROR_TEXT.stopped);
    const hang = new MockLanguageModelV4({
      doGenerate: (o) => new Promise((_, reject) => o.abortSignal?.addEventListener("abort", () => reject(o.abortSignal?.reason))),
    });
    current.model = hang;
    const pending = generateWith(target, { prompt: "hi" }).catch((e: unknown) => e);
    await new Promise((r) => setTimeout(r, 5));
    invalidateAi();
    expect(isSuperseded(await pending)).toBe(true);
  });
});

describe("streamWith", () => {
  it("streams, and frees its slot when nobody waits for it", async () => {
    const results = await Promise.all([1, 2, 3].map(() => streamWith(target, { prompt: "a b c" })));
    await expect(results[0].text).resolves.toBe("Fake answer to: a b c");
    await expect((await streamWith(target, { prompt: "d" })).text).resolves.toBe("Fake answer to: d");
  });

  it("gives a failure to onError", async () => {
    current.model = new MockLanguageModelV4({ doStream: async () => { throw refused(404); } });
    const errors: string[] = [];
    const result = await streamWith(target, { prompt: "hi", onError: (e) => errors.push(e.message) });
    await result.consumeStream();
    expect(errors).toEqual([AI_ERROR_TEXT.notFound]);
  });

  it("frees the slots of stopped streams", async () => {
    current.model = fakeModel({ delayMs: 10_000 });
    const ids = ["stream-01", "stream-02", "stream-03"];
    const errors: string[] = [];
    for (const id of ids) await streamWith(target, { prompt: "hi", abortSignal: registerStream(id), onError: (e) => errors.push(e.message) });
    expect(() => registerStream(ids[0])).toThrow(AI_ERROR_TEXT.duplicate);
    ids.forEach(stopStream);
    current.model = fakeModel({ delayMs: 0 });
    await expect(generateWith(target, { prompt: "next" })).resolves.toBe("Fake answer to: next");
    expect(errors).toEqual([]);
    finishStream(ids[0]);
  });
});

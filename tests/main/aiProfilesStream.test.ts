// The text stream in electron/features/ai/text.ts against the real call wrappers and a mock model.
import { APICallError } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AI_ERROR_TEXT, type AiTarget } from "../../electron/features/ai/aiCore";
import { fakeModel } from "../../electron/features/ai/aiFake";
import { invalidateAi } from "../../electron/features/ai/aiRun";
import { startStream, stopStream } from "../../electron/features/ai/text";
import type { AiStreamEvent } from "../../shared/ai/request";

const state = vi.hoisted(() => ({ model: null as unknown, events: [] as unknown[] }));
vi.mock("../../electron/features/ai/aiModels", () => ({ modelFor: () => state.model }));
vi.mock("../../electron/features/logger", () => ({ log: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
vi.mock("../../electron/ipc/handle", () => ({ emit: (_channel: string, event: unknown) => state.events.push(event) }));
vi.mock("../../electron/features/ai/profiles", () => ({
  targetFor: async (): Promise<AiTarget> => ({
    key: null,
    profile: {
      id: "1000000000000001", createdAt: 0, updatedAt: 0, name: "Test", provider: "openai-compatible", preset: "",
      baseUrl: "http://homelab:8000/v1", model: "m", temperature: null, maxOutputTokens: null,
    },
  }),
}));

const events = () => state.events as AiStreamEvent[];
const closed = () => vi.waitFor(() => expect(events().some((e) => e.kind !== "delta")).toBe(true));
const text = () => events().map((e) => (e.kind === "delta" ? e.text : "")).join("");

beforeEach(() => { state.events = []; state.model = fakeModel({ delayMs: 0 }); });

describe("startStream", () => {
  it("batches the deltas and ends once", async () => {
    await startStream("request-0001", { prompt: "one two three four" });
    await closed();
    expect(text()).toBe("Fake answer to: one two three four");
    expect(events().at(-1)).toEqual({ requestId: "request-0001", kind: "end" });
    expect(events().length).toBeLessThan(7);
  });

  it("sends a provider failure as one error", async () => {
    state.model = new MockLanguageModelV4({
      doStream: async () => { throw new APICallError({ message: "no", url: "http://homelab:8000/v1", requestBodyValues: {}, statusCode: 401, isRetryable: false }); },
    });
    await startStream("request-0002", { prompt: "hi" });
    await closed();
    expect(events()).toEqual([{ requestId: "request-0002", kind: "error", message: AI_ERROR_TEXT.key }]);
  });

  it("ends on a stop, errors on an invalidation, and frees the id", async () => {
    state.model = fakeModel({ delayMs: 30 });
    await startStream("request-0003", { prompt: "a b c d e f" });
    await expect(startStream("request-0003", { prompt: "again" })).rejects.toThrow(AI_ERROR_TEXT.duplicate);
    stopStream("request-0003");
    await closed();
    expect(events()).toEqual([{ requestId: "request-0003", kind: "end" }]);

    state.events = [];
    await startStream("request-0003", { prompt: "a b c d e f" });
    invalidateAi();
    await closed();
    expect(events()).toEqual([{ requestId: "request-0003", kind: "error", message: AI_ERROR_TEXT.stopped }]);
  });

  it("refuses a request with no prompt", async () => {
    await expect(startStream("request-0004", {})).rejects.toThrow("prompt");
  });
});

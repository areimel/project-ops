import { APICallError, RetryError } from "ai";
import { describe, expect, it } from "vitest";
import {
  AI_ERROR_TEXT, AiError, PROVIDER_BASE_URLS, PROVIDER_HOSTS, aiErrorText, callSettings, extractJson, mayRetryAsText,
  requestAllowed, slots, streamRegistry, targetHost,
} from "../../electron/features/ai/aiCore";
import { AI_REQUEST_MESSAGES } from "../../shared/ai/request";

const api = (statusCode: number, message = "nope"): APICallError =>
  new APICallError({ message, url: "https://api.example.com/v1/chat", requestBodyValues: {}, statusCode });
const named = (name: string, message = ""): Error => Object.assign(new Error(message), { name });

describe("aiErrorText", () => {
  const text = (e: unknown): string => aiErrorText(e, "homelab:8000");

  it("reads the status", () => {
    expect(text(api(401))).toBe(AI_ERROR_TEXT.key);
    expect(text(api(403))).toBe(AI_ERROR_TEXT.key);
    expect(text(api(404))).toBe(AI_ERROR_TEXT.notFound);
    expect(text(api(429))).toBe(AI_ERROR_TEXT.quota);
    expect(text(api(503))).toBe(AI_ERROR_TEXT.server);
  });

  it("looks inside a retry error", () => {
    const e = new RetryError({ message: "failed after 3 attempts", reason: "maxRetriesExceeded", errors: [api(429)] });
    expect(text(e)).toBe(AI_ERROR_TEXT.quota);
  });

  it("names a timeout, a stop, a redirect and an unreachable host", () => {
    expect(text(named("TimeoutError"))).toBe("homelab:8000 took too long to answer.");
    expect(text(new Error("net::ERR_CONNECTION_TIMED_OUT"))).toBe("homelab:8000 took too long to answer.");
    expect(text(named("AbortError"))).toBe(AI_ERROR_TEXT.stopped);
    expect(text(new Error("Redirect was cancelled"))).toBe(AI_ERROR_TEXT.redirect);
    for (const m of ["net::ERR_CONNECTION_REFUSED", "net::ERR_NAME_NOT_RESOLVED", "Cannot connect to API: ECONNREFUSED"]) {
      expect(text(new Error(m))).toBe("Could not reach homelab:8000.");
    }
    expect(aiErrorText(new Error("fetch failed"), "")).toBe("Could not reach the server.");
  });

  it("passes owner text through", () => {
    expect(text(new AiError("Attachments are not supported."))).toBe("Attachments are not supported.");
  });

  it("cuts a provider message and leaves no key or address in it", () => {
    const e = api(400, `bad sk-unsloth-abcdef123456 Bearer abc.def at https://homelab:8000/v1/x?key=1 ${"y".repeat(500)}`);
    const out = text(e);
    expect(out.startsWith("The request to homelab:8000 failed: bad (key) (key) at (address)")).toBe(true);
    expect(out).not.toMatch(/sk-unsloth|abc\.def|\/v1/);
    expect(out.length).toBeLessThan(260);
  });

  it("has a fallback for anything", () => {
    expect(text(undefined)).toBe("The request to homelab:8000 failed.");
  });
});

describe("mayRetryAsText", () => {
  it("retries a reply or a response format problem only", () => {
    expect(mayRetryAsText(named("AI_NoObjectGeneratedError"))).toBe(true);
    expect(mayRetryAsText(named("AI_NoOutputGeneratedError"))).toBe(true);
    expect(mayRetryAsText(api(400))).toBe(true);
    expect(mayRetryAsText(api(401))).toBe(false);
    expect(mayRetryAsText(new Error("net::ERR_CONNECTION_REFUSED"))).toBe(false);
  });
});

describe("callSettings", () => {
  it("leaves out what is null and lets an override win", () => {
    expect(callSettings({ temperature: null, maxOutputTokens: null })).toEqual({});
    expect(callSettings({ temperature: 0, maxOutputTokens: 100 })).toEqual({ temperature: 0, maxOutputTokens: 100 });
    expect(callSettings({ temperature: 1, maxOutputTokens: 100 }, { temperature: null, maxOutputTokens: 5 })).toEqual({ maxOutputTokens: 5 });
    expect(callSettings({ temperature: 1, maxOutputTokens: 100 }, { maxOutputTokens: undefined })).toEqual({ temperature: 1, maxOutputTokens: 100 });
  });
});

describe("requestAllowed", () => {
  const own = { provider: "openai-compatible", baseUrl: "http://homelab:8000/v1" } as const;

  it("keeps a profile with an address on its origin", () => {
    expect(requestAllowed(own, "http://homelab:8000/v1/chat/completions")).toBeNull();
    for (const url of ["http://homelab:8001/v1", "https://homelab:8000/v1", "http://other:8000/v1", "https://api.openai.com/v1"]) {
      expect(requestAllowed(own, url)).toBe(AI_ERROR_TEXT.refused);
    }
    expect(requestAllowed(own, "ftp://homelab/v1")).not.toBeNull();
    expect(requestAllowed(own, "http://user:pw@homelab:8000/v1")).not.toBeNull();
  });

  it("applies the address rule even on the same origin", () => {
    expect(requestAllowed({ provider: "openai-compatible", baseUrl: "http://example.com" }, "http://example.com/x")).not.toBeNull();
  });

  it("keeps a hosted provider on its one host", () => {
    for (const provider of ["anthropic", "openai", "google"] as const) {
      const profile = { provider, baseUrl: "" };
      expect(requestAllowed(profile, `${PROVIDER_BASE_URLS[provider]}/x?alt=sse`)).toBeNull();
      expect(requestAllowed(profile, "https://evil.test.example/v1")).toBe(AI_ERROR_TEXT.refused);
      expect(new URL(PROVIDER_BASE_URLS[provider]).host).toBe(PROVIDER_HOSTS[provider]);
      expect(targetHost(profile)).toBe(PROVIDER_HOSTS[provider]);
    }
    expect(requestAllowed({ provider: "anthropic", baseUrl: "" }, "https://api.openai.com/v1")).toBe(AI_ERROR_TEXT.refused);
    expect(requestAllowed({ provider: "openai-compatible", baseUrl: "" }, "https://api.openai.com/v1")).toBe(AI_ERROR_TEXT.refused);
    expect(targetHost(own)).toBe("homelab:8000");
  });
});

describe("slots", () => {
  it("lets at most max run, in order", async () => {
    const limiter = slots(2);
    let running = 0;
    let most = 0;
    const order: number[] = [];
    await Promise.all([1, 2, 3, 4, 5].map((n) => limiter.run(async () => {
      most = Math.max(most, ++running);
      await new Promise((r) => setTimeout(r, 2));
      order.push(n);
      running -= 1;
    })));
    expect(most).toBe(2);
    expect(order).toEqual([1, 2, 3, 4, 5]);
  });

  it("frees a slot once, and drops an aborted waiter", async () => {
    const limiter = slots(1);
    const release = await limiter.acquire();
    const stop = new AbortController();
    const waiter = limiter.acquire(stop.signal);
    stop.abort();
    await expect(waiter).rejects.toMatchObject({ name: "AbortError" });
    release();
    release();
    const second = await limiter.acquire();
    let third = false;
    void limiter.acquire().then(() => { third = true; });
    await new Promise((r) => setTimeout(r, 1));
    expect(third).toBe(false);
    second();
  });

  it("releases when the work throws", async () => {
    const limiter = slots(1);
    await expect(limiter.run(async () => { throw new Error("x"); })).rejects.toThrow("x");
    await expect(limiter.run(async () => 1)).resolves.toBe(1);
  });
});

describe("streamRegistry", () => {
  it("refuses a running id and more than the limit", () => {
    const registry = streamRegistry(2);
    registry.register("aaaaaaaa");
    expect(() => registry.register("aaaaaaaa")).toThrow(AI_ERROR_TEXT.duplicate);
    registry.register("bbbbbbbb");
    expect(() => registry.register("cccccccc")).toThrow(AI_REQUEST_MESSAGES.busy);
    registry.done("aaaaaaaa");
    expect(() => registry.register("cccccccc")).not.toThrow();
  });

  it("aborts on stop and stopAll", () => {
    const registry = streamRegistry();
    const a = registry.register("aaaaaaaa");
    const b = registry.register("bbbbbbbb");
    registry.stop("aaaaaaaa");
    expect([a.signal.aborted, b.signal.aborted]).toEqual([true, false]);
    registry.stopAll();
    expect(b.signal.aborted).toBe(true);
    registry.stop("unknown-id");
  });
});

describe("extractJson", () => {
  it("finds the first object or array in prose or a fence", () => {
    expect(extractJson('Here:\n```json\n{"a":[1,"}"]}\n```\nand {"b":2}')).toEqual({ a: [1, "}"] });
    expect(extractJson('list: [{"a":"\\"]"}] done')).toEqual([{ a: '"]' }]);
    expect(extractJson('a {not json} then {"ok":true}')).toEqual({ ok: true });
    expect(extractJson("<think>{</think> {\"a\":1}")).toEqual({ a: 1 });
  });

  it("gives undefined when there is none", () => {
    expect(extractJson("no json here")).toBeUndefined();
    expect(extractJson('{"a":')).toBeUndefined();
  });
});

describe("secrets in failure text", () => {
  it("redacts the exact key before the message is cut or re-spaced", async () => {
    const { aiErrorText, aiErrorTag } = await import("../../electron/features/ai/aiCore");
    const key = "local-key_1234.5678";
    const long = `${"x".repeat(190)} ${key} tail`;
    expect(aiErrorText(new Error(long), "homelab:8000", key)).not.toContain("local-key");
    expect(aiErrorText(new Error(`bad token ${key}`), "homelab:8000", key)).toContain("(key)");
    expect(aiErrorTag(Object.assign(new Error(`echo ${key}`), { name: "AI_APICallError", statusCode: 500 }))).toBe("AI_APICallError 500");
  });
});

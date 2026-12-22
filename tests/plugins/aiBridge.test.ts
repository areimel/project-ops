import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPluginAi } from "../../renderer/plugins/aiBridge";
import { PLUGIN_STREAMS_BUSY } from "../../renderer/plugins/aiBridgeModel";
import { createDisposers } from "../../renderer/plugins/runtimeModel";
import type { AiStreamEvent } from "../../shared/ai/request";

const listeners = new Set<(e: AiStreamEvent) => void>();
const invoke = vi.fn(async (_channel: string, ..._args: unknown[]): Promise<unknown> => undefined);
const push = (e: AiStreamEvent): void => { for (const l of [...listeners]) l(e); };
const startedId = (): string => String(invoke.mock.calls.find((c) => c[0] === "ai:stream-start")?.[1]);
const stops = (): number => invoke.mock.calls.filter((c) => c[0] === "ai:stream-stop").length;

beforeEach(() => {
  listeners.clear();
  invoke.mockReset();
  invoke.mockImplementation(async () => undefined);
  vi.stubGlobal("window", {
    app: { invoke, on: (_c: string, cb: (e: AiStreamEvent) => void) => { listeners.add(cb); return () => listeners.delete(cb); } },
  });
});
afterEach(() => { vi.unstubAllGlobals(); });

describe("ctx.ai.stream", () => {
  it("is subscribed before the start, so early text is not lost", async () => {
    invoke.mockImplementation(async (channel, id) => {
      if (channel === "ai:stream-start") push({ requestId: String(id), kind: "delta", text: "early" });
      return undefined;
    });
    const got: string[] = [];
    const s = createPluginAi("p", createDisposers()).stream({ prompt: "x" }, (t) => got.push(t));
    push({ requestId: startedId(), kind: "end" });
    await expect(s.done).resolves.toBe("early");
    expect(got).toEqual(["early"]);
    expect(listeners.size).toBe(0);
  });

  it("a throwing callback is logged and the stream goes on", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const s = createPluginAi("p", createDisposers()).stream({ prompt: "x" }, () => { throw new Error("bad"); });
    push({ requestId: startedId(), kind: "delta", text: "a" });
    push({ requestId: startedId(), kind: "end" });
    await expect(s.done).resolves.toBe("a");
    expect(log).toHaveBeenCalledWith("p: bad");
    log.mockRestore();
  });

  it("rejects on an error event and on a refused start", async () => {
    const ai = createPluginAi("p", createDisposers());
    const s = ai.stream({ prompt: "x" }, () => {});
    push({ requestId: startedId(), kind: "error", message: "no model" });
    await expect(s.done).rejects.toThrow("no model");
    invoke.mockImplementation(async () => { throw new Error("AI is off"); });
    await expect(ai.stream({ prompt: "x" }, () => {}).done).rejects.toThrow("AI is off");
    expect(listeners.size).toBe(0);
  });

  it("caps a plugin at two, and stop frees a slot", async () => {
    const ai = createPluginAi("p", createDisposers());
    const first = ai.stream({ prompt: "x" }, () => {});
    ai.stream({ prompt: "x" }, () => {});
    await expect(ai.stream({ prompt: "x" }, () => {}).done).rejects.toThrow(PLUGIN_STREAMS_BUSY);
    first.stop();
    first.stop();
    await expect(first.done).resolves.toBe("");
    expect(stops()).toBe(1);
    ai.stream({ prompt: "x" }, () => {});
    expect(listeners.size).toBe(2);
  });

  it("stops with the plugin, and does nothing afterwards", async () => {
    const disposers = createDisposers();
    const ai = createPluginAi("p", disposers);
    const s = ai.stream({ prompt: "x" }, () => {});
    expect(disposers.disposeAll()).toEqual([]);
    await expect(s.done).resolves.toBe("");
    expect(stops()).toBe(1);
    expect(listeners.size).toBe(0);
    invoke.mockClear();
    await expect(ai.stream({ prompt: "x" }, () => {}).done).resolves.toBe("");
    await expect(ai.generate({ prompt: "x" })).resolves.toBe("");
    await expect(ai.available()).resolves.toBe(false);
    await expect(ai.profiles()).resolves.toEqual([]);
    expect(invoke).not.toHaveBeenCalled();
  });
});

describe("ctx.ai calls", () => {
  const profile = { id: "a".repeat(16), name: "N", model: "m", baseUrl: "http://x/v1", hasKey: true };
  const settings = (ai: boolean) => ({ features: { ai }, aiRoles: {}, aiDefaultProfile: null });
  const answer = (on: boolean, list: unknown[]) => invoke.mockImplementation(async (c) => (c === "settings:get" ? settings(on) : list));

  it("available needs the feature and a profile", async () => {
    const ai = createPluginAi("p", createDisposers());
    answer(true, [profile]);
    await expect(ai.available()).resolves.toBe(true);
    answer(false, [profile]);
    await expect(ai.available()).resolves.toBe(false);
    answer(true, []);
    await expect(ai.available()).resolves.toBe(false);
  });

  it("profiles gives names only", async () => {
    answer(true, [profile]);
    await expect(createPluginAi("p", createDisposers()).profiles()).resolves.toEqual([{ id: profile.id, name: "N", model: "m" }]);
  });
});

import { describe, expect, it } from "vitest";
import type { UIMessageChunk } from "ai/ui";
import type { AiChatEvent } from "../../shared/ai/request";
import { newRequestId, streamAction } from "../../renderer/apps/chat/chatTransportModel";
import { IpcChatTransport } from "../../renderer/apps/chat/ipcTransport";

describe("chatTransportModel", () => {
  it("turns events of its own request into actions", () => {
    expect(streamAction("r", { requestId: "other", kind: "end" })).toEqual({ type: "ignore" });
    expect(streamAction("r", { requestId: "r", kind: "chunk", chunk: 1 })).toEqual({ type: "chunk", chunk: 1 });
    expect(streamAction("r", { requestId: "r", kind: "end" })).toEqual({ type: "close" });
    expect(streamAction("r", { requestId: "r", kind: "error", message: "no" })).toEqual({ type: "error", message: "no" });
  });
  it("makes ids main accepts", () => {
    expect(newRequestId(() => "1B4E28BA-2FA1-11D2-883F-0016D3CCA427")).toBe("chat-1b4e28ba-2fa1-11d2-883f-0016d3cca427");
    expect(() => newRequestId(() => "no spaces allowed")).toThrow();
  });
});

function fakeBridge(send: () => Promise<void> = () => Promise.resolve()) {
  const calls: unknown[][] = [];
  let listener: ((e: AiChatEvent) => void) | null = null;
  const bridge = {
    invoke: (async (...args: unknown[]) => { calls.push(args); if (args[0] === "ai:chat-send") await send(); }) as never,
    on: ((_channel: string, cb: (e: AiChatEvent) => void) => { listener = cb; return () => { listener = null; }; }) as never,
  };
  const emit = (e: Record<string, unknown>) => listener?.({ requestId: calls[0]![2] as string, ...e } as AiChatEvent);
  return { bridge, calls, emit, listening: () => listener !== null };
}

const transport = (bridge: ReturnType<typeof fakeBridge>["bridge"], conversationId: string | null = "c1") =>
  new IpcChatTransport({ conversationId: () => conversationId, profileId: () => "p1", bridge });

const send = (t: IpcChatTransport, abortSignal?: AbortSignal) =>
  t.sendMessages({ trigger: "submit-message", chatId: "x", messageId: undefined, messages: [], abortSignal });

async function read(stream: ReadableStream<UIMessageChunk>): Promise<UIMessageChunk[]> {
  const out: UIMessageChunk[] = [];
  for await (const chunk of stream) out.push(chunk);
  return out;
}

describe("IpcChatTransport", () => {
  it("sends the turn and streams its chunks to the end, then stops listening", async () => {
    const f = fakeBridge();
    const stream = await send(transport(f.bridge));
    expect(f.calls[0]).toEqual(["ai:chat-send", "c1", f.calls[0]![2], [], "p1"]);
    f.emit({ kind: "chunk", chunk: { type: "start" } });
    f.emit({ kind: "end" });
    expect(await read(stream)).toEqual([{ type: "start" }]);
    expect(f.listening()).toBe(false);
  });

  it("fails the stream with main's message", async () => {
    const f = fakeBridge();
    const stream = await send(transport(f.bridge));
    f.emit({ kind: "error", message: "The model is not there." });
    await expect(read(stream)).rejects.toThrow("The model is not there.");
    expect(f.listening()).toBe(false);
  });

  it("rejects when main refuses the turn", async () => {
    const f = fakeBridge(() => Promise.reject(new Error("AI is switched off.")));
    await expect(send(transport(f.bridge))).rejects.toThrow("AI is switched off.");
    expect(f.listening()).toBe(false);
  });

  it("stops main and closes on abort", async () => {
    const f = fakeBridge();
    const abort = new AbortController();
    const stream = await send(transport(f.bridge), abort.signal);
    abort.abort();
    expect(await read(stream)).toEqual([]);
    expect(f.calls.at(-1)![0]).toBe("ai:chat-stop");
    expect(f.listening()).toBe(false);
  });

  it("needs a saved conversation, and reconnects to nothing", async () => {
    const t = transport(fakeBridge().bridge, null);
    await expect(send(t)).rejects.toThrow();
    expect(await t.reconnectToStream()).toBeNull();
  });
});

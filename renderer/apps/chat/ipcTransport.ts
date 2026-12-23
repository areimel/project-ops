// The AI SDK's transport over the app's IPC: main runs the model, the page only reads chunks.
import type { ChatTransport, UIMessage, UIMessageChunk } from "ai/ui";
import type { AppBridge } from "../../../shared/ipc/bridge";
import { newRequestId, streamAction } from "./chatTransportModel";

export interface IpcTransportOptions {
  conversationId(): string | null;
  /** The owner's pick; null = the profile of the chat role. */
  profileId(): string | null;
  /** `window.app`; injected by tests. */
  bridge?: Pick<AppBridge, "invoke" | "on">;
}

export class IpcChatTransport implements ChatTransport<UIMessage> {
  constructor(private readonly options: IpcTransportOptions) {}

  async sendMessages({ messages, abortSignal }: Parameters<ChatTransport<UIMessage>["sendMessages"]>[0]): Promise<ReadableStream<UIMessageChunk>> {
    const bridge = this.options.bridge ?? window.app;
    const conversationId = this.options.conversationId();
    if (!conversationId) throw new Error("This chat has not been saved yet.");
    const requestId = newRequestId();
    let controller!: ReadableStreamDefaultController<UIMessageChunk>;
    let done = false;
    let off = (): void => {};

    /** False when the stream was already over. */
    const finish = (): boolean => {
      if (done) return false;
      done = true;
      off();
      abortSignal?.removeEventListener("abort", abort);
      return true;
    };
    const stopMain = (): void => {
      bridge.invoke("ai:chat-stop", requestId).catch((e: unknown) => console.error("Could not stop the answer:", e));
    };
    const abort = (): void => {
      if (!finish()) return;
      stopMain();
      controller.close();
    };

    const stream = new ReadableStream<UIMessageChunk>({
      start: (c) => { controller = c; },
      cancel: () => { if (finish()) stopMain(); },
    });
    if (abortSignal?.aborted) {
      done = true;
      controller.close();
      return stream;
    }
    // Listen before sending: chunks can arrive before the send resolves.
    off = bridge.on("ai:chat-chunk", (event) => {
      if (done) return;
      const action = streamAction(requestId, event);
      if (action.type === "chunk") controller.enqueue(action.chunk as UIMessageChunk);
      else if (action.type === "close") { if (finish()) controller.close(); }
      else if (action.type === "error") { if (finish()) controller.error(new Error(action.message)); }
    });
    abortSignal?.addEventListener("abort", abort, { once: true });

    try {
      await bridge.invoke("ai:chat-send", conversationId, requestId, messages, this.options.profileId());
    } catch (e) {
      finish();
      if (!abortSignal?.aborted) throw e instanceof Error ? e : new Error(String(e));
    }
    // A stop sent while main was still accepting the turn may have found nothing to stop.
    if (abortSignal?.aborted) stopMain();
    return stream;
  }

  async reconnectToStream(): Promise<null> {
    return null;
  }
}

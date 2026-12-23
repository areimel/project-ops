/** The pure part of the IPC chat transport. */
import { isAiRequestId, type AiChatEvent } from "../../../shared/ai/request";

export type StreamAction =
  | { type: "ignore" }
  | { type: "chunk"; chunk: unknown }
  | { type: "close" }
  | { type: "error"; message: string };

/** What one `ai:chat-chunk` push means for the stream of `requestId`. */
export function streamAction(requestId: string, event: AiChatEvent): StreamAction {
  if (event.requestId !== requestId) return { type: "ignore" };
  if (event.kind === "chunk") return { type: "chunk", chunk: event.chunk };
  if (event.kind === "end") return { type: "close" };
  return { type: "error", message: event.message };
}

/** A new request id in the shape main accepts. `uuid` is injected for tests. */
export function newRequestId(uuid: () => string = () => crypto.randomUUID()): string {
  const id = `chat-${uuid()}`.toLowerCase();
  if (!isAiRequestId(id)) throw new Error("Could not make a request id.");
  return id;
}

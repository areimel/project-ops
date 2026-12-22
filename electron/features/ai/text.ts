// The generic text calls (plugins use them through ctx.ai) and the text stream every module shares: one request id,
// `ai:stream-event` pushes of batched deltas, then one `end` or `error`.
import {
  AI_REQUEST_MESSAGES, healAiTextRequest, type AiStreamEvent, type AiTextRequest,
} from "../../../shared/ai/request";
import { emit } from "../../ipc/handle";
import { AI_ERROR_TEXT, AiError } from "./aiCore";
import { finishStream, generateWith, registerStream, stopStream as abortStream, streamWith } from "./aiRun";
import { targetFor } from "./profiles";

export const FLUSH_MS = 40;

/** Starts the model call; give `signal` and `onError` to `streamWith`. */
export type TextSource = (run: { signal: AbortSignal; onError: (error: Error) => void }) => Promise<{ textStream: AsyncIterable<string> }>;

const running = new Map<string, AbortSignal>();
const stoppedByPage = new WeakSet<AbortSignal>();   // a stop the page asked for ends the stream; any other abort is an error

const push = (event: AiStreamEvent): void => emit("ai:stream-event", event);

/** Sends the deltas, a burst of small ones as one push, then the one closing event. Never rejects. */
async function pump(requestId: string, signal: AbortSignal, source: TextSource): Promise<void> {
  let buffer = "";
  let timer: ReturnType<typeof setTimeout> | null = null;
  let failure: string | null = null;
  const flush = (): void => {
    if (timer) clearTimeout(timer);
    timer = null;
    if (buffer !== "" && !signal.aborted) push({ requestId, kind: "delta", text: buffer });
    buffer = "";
  };
  try {
    const result = await source({ signal, onError: (e) => { failure = e.message; } });
    for await (const delta of result.textStream) {
      if (signal.aborted) break;
      buffer += delta;
      timer ??= setTimeout(flush, FLUSH_MS);
    }
  } catch (e) {
    failure ??= e instanceof AiError ? e.message : AI_ERROR_TEXT.server;
  }
  flush();
  close(requestId, signal, failure);
}

function close(requestId: string, signal: AbortSignal, failure: string | null): void {
  if (running.get(requestId) === signal) running.delete(requestId);
  if (!signal.aborted) finishStream(requestId);   // an abort already took it out of the registry
  if (stoppedByPage.has(signal)) push({ requestId, kind: "end" });
  else if (signal.aborted) push({ requestId, kind: "error", message: AI_ERROR_TEXT.stopped });
  else if (failure !== null) push({ requestId, kind: "error", message: failure });
  else push({ requestId, kind: "end" });
}

/**
 * Names a stream, prepares it and resolves once it is accepted; the text then arrives by push. `prepare` does what
 * can still refuse the request (the profile, the article to read) and returns the call to make. Its failure
 * rejects, with no push. Throws for a running id or when too many streams run.
 */
export async function openTextStream(requestId: string, prepare: (signal: AbortSignal) => Promise<TextSource>): Promise<void> {
  const signal = registerStream(requestId);
  running.set(requestId, signal);
  let source: TextSource;
  try {
    source = await prepare(signal);
  } catch (e) {
    if (signal.aborted) { close(requestId, signal, null); return; }
    running.delete(requestId);
    finishStream(requestId);
    throw e;
  }
  if (signal.aborted) { close(requestId, signal, null); return; }
  void pump(requestId, signal, source);
}

/** Stops any text stream; unknown ids do nothing. */
export function stopStream(requestId: string): void {
  const signal = running.get(requestId);
  if (signal) stoppedByPage.add(signal);
  abortStream(requestId);
}

function healed(raw: unknown): AiTextRequest {
  const request = healAiTextRequest(raw);
  if (typeof request === "string") throw new Error(request || AI_REQUEST_MESSAGES.prompt);
  return request;
}

const target = (r: AiTextRequest) => targetFor({ profileId: r.profileId, role: r.role ?? "plugins" });

export async function generateText(raw: unknown): Promise<{ text: string }> {
  const request = healed(raw);
  const { system, prompt, maxOutputTokens } = request;
  return { text: await generateWith(await target(request), { system, prompt, maxOutputTokens }) };
}

export async function startStream(requestId: string, raw: unknown): Promise<void> {
  const request = healed(raw);
  const { system, prompt, maxOutputTokens } = request;
  await openTextStream(requestId, async () => {
    const chosen = await target(request);
    return ({ signal, onError }) => streamWith(chosen, { system, prompt, maxOutputTokens, abortSignal: signal, onError });
  });
}

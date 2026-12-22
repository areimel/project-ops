// The call wrappers everything else uses. Every model call shares one limiter (three at once) and a whole-call
// timeout, can be stopped, and fails with an owner-readable Error (aiCore.aiErrorText). `invalidateAi` (import,
// reset) and `shutdownAi` (the real shutdown path) abort everything; a call they cut off fails as superseded.
import {
  Output, generateText, isStepCount, streamText,
  type ModelMessage, type StopCondition, type ToolSet,
} from "ai";
import * as z from "zod";
import { AI_REQUEST_LIMITS } from "../../../shared/ai/request";
import { supersededError } from "../../../shared/superseded";
import { log } from "../logger";
import {
  AI_ERROR_TEXT, AI_MAX_STEPS, AI_TIMEOUT_MS, AiError, aiErrorTag, aiErrorText, callSettings, extractJson, mayRetryAsText,
  slots, streamRegistry, targetHost, type AiTarget,
} from "./aiCore";
import { modelFor } from "./aiModels";

globalThis.AI_SDK_LOG_WARNINGS = false;

const limiter = slots(AI_REQUEST_LIMITS.concurrent, AI_REQUEST_LIMITS.queued);
const streams = streamRegistry();
let root = new AbortController();

/** The SDK would fetch a file part's address itself, around aiFetch; nothing here sends files, so it is refused. */
const noDownloads = async (requests: unknown[]): Promise<never[]> => {
  if (requests.length > 0) throw new AiError("Attachments are not supported.");   // it is called with none too
  return [];
};

interface Call {
  waiting: AbortSignal;              // aborts the wait for a slot
  start(): AbortSignal;              // once a slot is held: the call's signal, with the timeout running from now
  fail(e: unknown): Error;
}

/** One call's signals (the app-wide one, the caller's and the timeout) and how its failure reads. */
function call(target: AiTarget, caller?: AbortSignal): Call {
  const app = root.signal;
  const waiting = AbortSignal.any([app, ...(caller ? [caller] : [])]);
  let timeout: AbortSignal | null = null;
  const host = targetHost(target.profile);
  return {
    waiting,
    start() {
      timeout = AbortSignal.timeout(AI_TIMEOUT_MS);
      return AbortSignal.any([waiting, timeout]);
    },
    fail(e) {
      if (app.aborted) return supersededError();
      if (caller?.aborted) return new AiError(AI_ERROR_TEXT.stopped);
      const text = timeout?.aborted ? `${host || "The server"} took too long to answer.` : aiErrorText(e, host, target.key);
      // The log gets the host, the error class and the status only: a provider's message can echo request content.
      log.warn("ai", `call to ${host} failed: ${timeout?.aborted ? "timeout" : aiErrorTag(e)}`);
      return new AiError(text);
    },
  };
}

export interface GenerateOptions { system?: string; prompt: string; maxOutputTokens?: number; signal?: AbortSignal }

function request(target: AiTarget, options: GenerateOptions, signal: AbortSignal) {
  return {
    model: modelFor(target),
    instructions: options.system,
    prompt: options.prompt,
    abortSignal: signal,
    experimental_download: noDownloads,
    ...callSettings(target.profile, { maxOutputTokens: options.maxOutputTokens }),
  };
}

export async function generateWith(target: AiTarget, options: GenerateOptions): Promise<string> {
  const c = call(target, options.signal);
  try {
    return await limiter.run(async () => (await generateText(request(target, options, c.start()))).text, c.waiting);
  } catch (e) {
    throw c.fail(e);
  }
}

export interface ObjectOptions<T> { system?: string; prompt: string; schema: z.ZodType<T>; signal?: AbortSignal }

/** The schema is also put in the instructions: many OpenAI-compatible servers take "JSON" but no schema. */
function jsonInstructions(system: string | undefined, schema: z.ZodType): string {
  let shape = "";
  try { shape = ` that matches this JSON schema: ${JSON.stringify(z.toJSONSchema(schema, { io: "input", unrepresentable: "any" }))}`; }
  catch { /* a schema with no JSON form is still checked on the way back */ }
  return `${system ? `${system}\n\n` : ""}Reply with JSON only${shape}`;
}

function parsed<T>(schema: z.ZodType<T>, text: unknown): T | undefined {
  if (typeof text !== "string") return undefined;
  const result = schema.safeParse(extractJson(text));
  return result.success ? result.data : undefined;
}

/** Structured output; a plain text call with the JSON read out of it when the server or the model cannot do it. */
export async function objectWith<T>(target: AiTarget, options: ObjectOptions<T>): Promise<T> {
  const c = call(target, options.signal);
  const base = { system: jsonInstructions(options.system, options.schema), prompt: options.prompt };
  try {
    return await limiter.run(async () => {
      const signal = c.start();
      try {
        const result = await generateText({ ...request(target, base, signal), output: Output.object({ schema: options.schema }) });
        return result.output as T;
      } catch (e) {
        if (signal.aborted || !mayRetryAsText(e)) throw e;
        const early = parsed(options.schema, (e as { text?: unknown }).text);
        if (early !== undefined) return early;
      }
      const value = parsed(options.schema, (await generateText(request(target, base, signal))).text);
      if (value === undefined) throw new AiError(AI_ERROR_TEXT.object);
      return value;
    }, c.waiting);
  } catch (e) {
    throw c.fail(e);
  }
}

export interface StreamOptions<TOOLS extends ToolSet = ToolSet> {
  system?: string;
  prompt?: string;                       // one of prompt and messages
  messages?: ModelMessage[];             // no system messages: use `system`
  tools?: TOOLS;
  stopWhen?: StopCondition<TOOLS> | StopCondition<TOOLS>[];   // default: AI_MAX_STEPS steps
  abortSignal?: AbortSignal;
  maxOutputTokens?: number;
  onError?: (error: Error) => void;      // a failure or the timeout, owner-readable; never a stop
}

/**
 * A started stream. A stream's failures do not reject: they are `error` parts in `result.stream` (textStream just
 * ends), so give `onError`, and give `toUIMessageStream` an `onError` of its own. The slot is held until the stream
 * ends or is aborted, whether or not anyone reads it.
 */
export async function streamWith<TOOLS extends ToolSet = ToolSet>(
  target: AiTarget, options: StreamOptions<TOOLS>,
): Promise<ReturnType<typeof streamText<TOOLS>>> {
  const c = call(target, options.abortSignal);
  const { abortSignal: caller, onError, system, prompt, messages, tools, stopWhen, maxOutputTokens } = options;
  const app = root.signal;
  let release: (() => void) | null = null;
  try {
    release = await limiter.acquire(c.waiting);
    const done = release;
    const signal = c.start();
    const result = streamText<TOOLS>({
      model: modelFor(target),
      instructions: system,
      ...(messages ? { messages } : { prompt: prompt ?? "" }),
      tools,
      stopWhen: stopWhen ?? isStepCount(AI_MAX_STEPS),
      abortSignal: signal,
      experimental_download: noDownloads,
      ...callSettings(target.profile, { maxOutputTokens }),
      onError: ({ error }: { error: unknown }) => { const failed = c.fail(error); onError?.(failed); },
      onAbort: () => { if (!caller?.aborted && !app.aborted) onError?.(c.fail(signal.reason)); },
    });
    signal.addEventListener("abort", done, { once: true });
    void Promise.resolve(result.consumeStream()).catch(() => undefined).finally(done);
    return result;
  } catch (e) {
    release?.();
    throw c.fail(e);
  }
}

/** Names a stream so it can be stopped; throws when the id is running or too many are. */
export function registerStream(requestId: string): AbortSignal {
  return streams.register(requestId).signal;
}
export function stopStream(requestId: string): void { streams.stop(requestId); }
export function finishStream(requestId: string): void { streams.done(requestId); }

function abortAll(): void {
  root.abort();
  root = new AbortController();
  streams.stopAll();
}
export function invalidateAi(): void { abortAll(); }
export function shutdownAi(): void { abortAll(); }

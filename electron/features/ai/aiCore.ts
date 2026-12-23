// The pure part of the AI calls: owner-readable errors, the profile's call settings, the concurrency limiter, the
// stream registry, the rule for which address a profile may request, and reading JSON out of a plain reply.
import type { RecordBase } from "../../../shared/collections/base";
import { isObject } from "../../../shared/collections/heal";
import { aiAddressProblem, aiHost } from "../../../shared/ai/address";
import type { AiProfileFields, AiProvider } from "../../../shared/ai/profiles";
import { AI_REQUEST_LIMITS, AI_REQUEST_MESSAGES } from "../../../shared/ai/request";

export interface AiTarget { profile: RecordBase & AiProfileFields; key: string | null }

export const AI_TIMEOUT_MS = 120_000;   // one whole call, every step of it
export const AI_MAX_STEPS = 5;          // the default step limit of a call with tools

export const PROVIDER_BASE_URLS = {
  anthropic: "https://api.anthropic.com/v1",
  openai: "https://api.openai.com/v1",
  google: "https://generativelanguage.googleapis.com/v1beta",
} as const satisfies Partial<Record<AiProvider, string>>;

/** The one host a hosted provider may be asked on when the profile has no address of its own. */
export const PROVIDER_HOSTS = {
  anthropic: new URL(PROVIDER_BASE_URLS.anthropic).host,
  openai: new URL(PROVIDER_BASE_URLS.openai).host,
  google: new URL(PROVIDER_BASE_URLS.google).host,
} as const satisfies Partial<Record<AiProvider, string>>;

/** Text already fit for the owner. */
export class AiError extends Error {}

export const AI_ERROR_TEXT = {
  key: "The server refused the API key.",
  noKey: "This profile has no API key. Add one in Settings > AI.",
  notFound: "The server does not know that model or address.",
  quota: "The server's rate limit or quota was reached. Try again later.",
  server: "The server is not answering right now.",
  stopped: "The request was stopped.",
  redirect: "The server redirected the request. Enter its final address.",
  refused: "That address may not be requested for this profile.",
  object: "The model did not answer in the expected form.",
  duplicate: "That request is already running.",
  tooMuch: "The server sent too much data.",
} as const;

/** Why `url` may not be requested for this profile, or null. */
export function requestAllowed(profile: Pick<AiProfileFields, "provider" | "baseUrl">, url: string): string | null {
  const problem = aiAddressProblem(url);
  if (problem) return problem;
  const u = new URL(url);
  if (profile.baseUrl !== "") {
    if (aiAddressProblem(profile.baseUrl) !== null) return AI_ERROR_TEXT.refused;
    return u.origin === new URL(profile.baseUrl).origin ? null : AI_ERROR_TEXT.refused;
  }
  if (profile.provider === "openai-compatible") return AI_ERROR_TEXT.refused;
  return u.protocol === "https:" && u.host === PROVIDER_HOSTS[profile.provider] ? null : AI_ERROR_TEXT.refused;
}

/** The host a profile talks to, for messages and log lines. */
export function targetHost(profile: Pick<AiProfileFields, "provider" | "baseUrl">): string {
  if (profile.baseUrl !== "") return aiHost(profile.baseUrl);
  return profile.provider === "openai-compatible" ? "" : PROVIDER_HOSTS[profile.provider];
}

/** Our own error inside an SDK wrapper (a body read that `capResponse` cut off fails as an API call error). */
export function ownError(e: unknown): AiError | null {
  for (let at: unknown = e, depth = 0; depth < 5 && isObject(at); at = at.cause, depth += 1) {
    if (at instanceof AiError) return at;
  }
  return null;
}

/** A retried call fails as a RetryError around the last real failure. */
function unwrap(e: unknown): unknown {
  const last = isObject(e) && e.name === "AI_RetryError" && e.lastError !== undefined ? e.lastError : e;
  return ownError(last) ?? last;
}

const statusOf = (e: unknown): number | null => (isObject(e) && typeof e.statusCode === "number" ? e.statusCode : null);

/** A provider's message cut down: no address, nothing that looks like a key, at most 200 characters. */
function scrub(message: string, key?: string | null): string {
  // The exact key goes first, before anything is cut or re-spaced, so a part of it can never survive.
  const clean = (key ? message.replaceAll(key, "(key)") : message)
    .replace(/[a-z][a-z0-9+.-]*:\/\/\S+/gi, "(address)")
    .replace(/\bBearer\s+\S+/gi, "(key)")
    .replace(/\b(?:sk|pk|rk|AIza)[-_A-Za-z0-9*.]{6,}/g, "(key)")
    .replace(/\s+/g, " ")
    .trim();
  return clean.length > 200 ? `${clean.slice(0, 199)}…` : clean;
}

/** One owner-readable line for a failed call. */
export function aiErrorText(e: unknown, host: string, key?: string | null): string {
  const err = unwrap(e);
  if (err instanceof AiError) return err.message;
  const where = host || "the server";
  const name = isObject(err) && typeof err.name === "string" ? err.name : "";
  const message = isObject(err) && typeof err.message === "string" ? err.message : typeof err === "string" ? err : "";
  if (name === "AbortError") return AI_ERROR_TEXT.stopped;
  if (name === "TimeoutError" || /ERR_(CONNECTION_)?TIMED_OUT|ETIMEDOUT|timed out/i.test(message)) {
    return `${where} took too long to answer.`;
  }
  if (name === "AI_LoadAPIKeyError") return AI_ERROR_TEXT.noKey;
  const status = statusOf(err);
  if (status === 401 || status === 403) return AI_ERROR_TEXT.key;
  if (status === 404) return AI_ERROR_TEXT.notFound;
  if (status === 429 || status === 402) return AI_ERROR_TEXT.quota;
  if (status !== null && status >= 500) return AI_ERROR_TEXT.server;
  if (status === null && /redirect/i.test(message)) return AI_ERROR_TEXT.redirect;
  if (status === null && /cannot connect|could not connect|fetch failed|net::ERR_|ECONN|ENOTFOUND|EAI_AGAIN|EHOSTUNREACH|ENETUNREACH|getaddrinfo/i.test(message)) {
    return `Could not reach ${where}.`;
  }
  const detail = scrub(message, key);
  return detail ? `The request to ${where} failed: ${detail}` : `The request to ${where} failed.`;
}

/** What a log line may say about a failure: the error's class name and HTTP status, never its message. */
export function aiErrorTag(e: unknown): string {
  const err = unwrap(e);
  const name = isObject(err) && typeof err.name === "string" ? err.name.replace(/[^A-Za-z0-9_]/g, "").slice(0, 60) : "";
  const status = statusOf(err);
  return [name || "Error", status ? String(status) : ""].filter(Boolean).join(" ");
}

/**
 * True when a structured-output call failed in a way a plain text call may get past: the reply was not the object,
 * or the server does not take a response format (400 or 422). A refused key or an unreachable server is not.
 */
export function mayRetryAsText(e: unknown): boolean {
  const err = unwrap(e);
  const name = isObject(err) && typeof err.name === "string" ? err.name : "";
  if (["AI_NoObjectGeneratedError", "AI_NoOutputGeneratedError", "AI_UnsupportedFunctionalityError"].includes(name)) return true;
  const status = statusOf(err);
  return status === 400 || status === 422;
}

export interface CallSettings { temperature?: number; maxOutputTokens?: number }

/** The profile's settings for one call. An override replaces the profile's value; null leaves the setting out. */
export function callSettings(
  profile: Pick<AiProfileFields, "temperature" | "maxOutputTokens">,
  overrides: { temperature?: number | null; maxOutputTokens?: number | null } = {},
): CallSettings {
  const temperature = overrides.temperature === undefined ? profile.temperature : overrides.temperature;
  const maxOutputTokens = overrides.maxOutputTokens === undefined ? profile.maxOutputTokens : overrides.maxOutputTokens;
  return { ...(temperature === null ? {} : { temperature }), ...(maxOutputTokens === null ? {} : { maxOutputTokens }) };
}

export interface Slots {
  acquire(signal?: AbortSignal): Promise<() => void>;   // resolves to the release, which may be called twice
  run<T>(fn: () => Promise<T>, signal?: AbortSignal): Promise<T>;
}

/**
 * At most `max` holders at once; the rest wait in order, and an aborted waiter leaves the queue. With `queued` already
 * waiting, the next is refused.
 */
export function slots(max: number, queued = Infinity): Slots {
  let held = 0;
  const waiting: (() => void)[] = [];
  const releaser = (): (() => void) => {
    let done = false;
    return () => {
      if (done) return;
      done = true;
      const next = waiting.shift();
      if (next) next();           // the slot passes straight on
      else held -= 1;
    };
  };
  const acquire = (signal?: AbortSignal): Promise<() => void> =>
    new Promise((resolve, reject) => {
      if (signal?.aborted) { reject(signal.reason); return; }
      if (held < max) { held += 1; resolve(releaser()); return; }
      if (waiting.length >= queued) { reject(new AiError(AI_REQUEST_MESSAGES.busy)); return; }
      const grant = (): void => {
        signal?.removeEventListener("abort", leave);
        resolve(releaser());
      };
      const leave = (): void => {
        waiting.splice(waiting.indexOf(grant), 1);
        reject(signal?.reason);
      };
      waiting.push(grant);
      signal?.addEventListener("abort", leave, { once: true });
    });
  return {
    acquire,
    async run(fn, signal) {
      const release = await acquire(signal);
      try { return await fn(); } finally { release(); }
    },
  };
}

export interface StreamRegistry {
  register(requestId: string): AbortController;   // throws for a running id, or when the registry is full
  stop(requestId: string): void;
  stopAll(): void;
  done(requestId: string): void;
}

export function streamRegistry(max: number = AI_REQUEST_LIMITS.streams): StreamRegistry {
  const running = new Map<string, AbortController>();
  return {
    register(requestId) {
      if (running.has(requestId)) throw new AiError(AI_ERROR_TEXT.duplicate);
      if (running.size >= max) throw new AiError(AI_REQUEST_MESSAGES.busy);
      const controller = new AbortController();
      running.set(requestId, controller);
      return controller;
    },
    stop(requestId) {
      running.get(requestId)?.abort();
      running.delete(requestId);
    },
    stopAll() {
      for (const controller of running.values()) controller.abort();
      running.clear();
    },
    done(requestId) { running.delete(requestId); },
  };
}

export const JSON_REPLY_LIMITS = { chars: 400_000, candidates: 50 } as const;

/**
 * The first complete JSON object or array in a reply that may hold prose or a code fence around it. One pass pairs
 * the brackets (this runs on the main thread, on text a server chose), then at most a fixed number are parsed.
 */
export function extractJson(reply: string): unknown {
  const text = reply.slice(0, JSON_REPLY_LIMITS.chars);
  const ends = closings(text);
  let tried = 0;
  for (let start = 0; start < text.length && tried < JSON_REPLY_LIMITS.candidates; start += 1) {
    if (ends[start] === 0) continue;
    tried += 1;
    try { return JSON.parse(text.slice(start, ends[start] + 1)); } catch { /* not JSON; try the next one */ }
  }
  return undefined;
}

/**
 * For each opening bracket, the index of the one that closes it; 0 when none does. Quotes count only inside
 * brackets, and a line break ends a string (JSON allows none), so a stray quote in prose cannot swallow the rest.
 */
function closings(text: string): Int32Array {
  const ends = new Int32Array(text.length);
  const open: number[] = [];
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (quoted) {
      if (c === "\\") i += 1;
      else if (c === '"' || c === "\n") quoted = false;
    } else if (c === "{" || c === "[") open.push(i);
    else if (open.length === 0) continue;
    else if (c === '"') quoted = true;
    else if (c === "}" || c === "]") {
      const start = open.pop()!;
      if (text[start] === (c === "}" ? "{" : "[")) ends[start] = i;
      else open.length = 0;       // crossed brackets: nothing still open can be JSON
    }
  }
  return ends;
}

export const AI_RESPONSE_MAX_BYTES = 32 * 1024 * 1024;   // one response, a whole stream included

/** The same response with its body cut off by an error past `maxBytes`. Counts as it passes; nothing is buffered. */
export function capResponse(response: Response, maxBytes: number = AI_RESPONSE_MAX_BYTES): Response {
  if (!response.body) return response;
  let size = 0;
  const counted = response.body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      size += chunk.byteLength;
      if (size > maxBytes) controller.error(new AiError(AI_ERROR_TEXT.tooMuch));
      else controller.enqueue(chunk);
    },
  }));
  const { status, statusText, headers } = response;
  return new Response(counted, { status, statusText, headers });
}

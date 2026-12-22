// The generic text request (plugins, and any page code that wants one answer) and the events of a text stream.
import { isRecordId } from "../collections/base";
import { isObject } from "../collections/heal";
import { AI_LIMITS } from "./profiles";
import { isAiRole, type AiRoleId } from "./roles";

export const AI_REQUEST_LIMITS = { promptChars: 200_000, systemChars: 20_000, maxOutputTokens: AI_LIMITS.maxOutputTokens, concurrent: 3, queued: 16, streams: 8 } as const;

export interface AiTextRequest {
  prompt: string;
  system?: string;
  profileId?: string;        // a profile by id; wins over `role`
  role?: AiRoleId;           // default "plugins"
  maxOutputTokens?: number;
}

export const AI_REQUEST_MESSAGES = {
  prompt: "A request needs a prompt.",
  long: "That prompt is too long.",
  noProfile: "No AI profile is set up. Add one in Settings > AI.",
  off: "AI is switched off in Settings > Features.",
  busy: "Too many AI requests are running. Try again in a moment.",
} as const;

/** The request with only valid keys, or the owner-readable reason it cannot run. */
export function healAiTextRequest(raw: unknown): AiTextRequest | string {
  if (!isObject(raw) || typeof raw.prompt !== "string" || raw.prompt.trim() === "") return AI_REQUEST_MESSAGES.prompt;
  if (raw.prompt.length > AI_REQUEST_LIMITS.promptChars) return AI_REQUEST_MESSAGES.long;
  const out: AiTextRequest = { prompt: raw.prompt };
  if (typeof raw.system === "string" && raw.system.trim() !== "") {
    if (raw.system.length > AI_REQUEST_LIMITS.systemChars) return AI_REQUEST_MESSAGES.long;
    out.system = raw.system;
  }
  if (isRecordId(raw.profileId)) out.profileId = raw.profileId;
  if (isAiRole(raw.role)) out.role = raw.role;
  const m = raw.maxOutputTokens;
  if (typeof m === "number" && Number.isInteger(m) && m >= 1 && m <= AI_REQUEST_LIMITS.maxOutputTokens) out.maxOutputTokens = m;
  return out;
}

/** A request id the page makes up for one stream: it names the stream in pushes and in stop. */
export const AI_REQUEST_ID = /^[a-z0-9-]{8,64}$/;
export const isAiRequestId = (x: unknown): x is string => typeof x === "string" && AI_REQUEST_ID.test(x);

/** One push of a text stream (`ai:stream-event`). After `end` or `error` nothing more arrives for that id. */
export type AiStreamEvent =
  | { requestId: string; kind: "delta"; text: string }
  | { requestId: string; kind: "end" }
  | { requestId: string; kind: "error"; message: string };

/** One push of a chat turn (`ai:chat-chunk`). `chunk` is an AI SDK UIMessageChunk, passed through as data. */
export type AiChatEvent =
  | { requestId: string; kind: "chunk"; chunk: unknown }
  | { requestId: string; kind: "end" }
  | { requestId: string; kind: "error"; message: string };

export interface AiTestResult { ok: boolean; text: string; ms: number }   // text: the model's reply, or why it failed

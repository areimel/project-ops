// The pure part of ctx.ai: request ids, option checks, what a stream event means and the per-plugin stream cap.
import { AI_REQUEST_LIMITS, AI_REQUEST_MESSAGES, type AiStreamEvent, type AiTextRequest } from "../../shared/ai/request";
import { isRecordId } from "../../shared/collections/base";
import { isObject } from "../../shared/collections/heal";

export const PLUGIN_STREAM_CAP = 2;
export const PLUGIN_STREAMS_BUSY = `A plugin can have ${PLUGIN_STREAM_CAP} AI streams running at once. Wait for one to finish or stop it.`;

/** `uuid` gives lower-case hex and dashes, so the id passes `isAiRequestId`. */
export const makeRequestId = (uuid: () => string = () => crypto.randomUUID()): string => `plugin-${uuid()}`;

function need(ok: boolean, message: string): asserts ok { if (!ok) throw new Error(message); }

/** The request for main from a plugin's options. A wrong value is refused here, not silently dropped. */
export function pluginAiRequest(options: unknown): AiTextRequest {
  need(isObject(options) && typeof options.prompt === "string" && options.prompt.trim() !== "", AI_REQUEST_MESSAGES.prompt);
  const { prompt, system, profile, maxOutputTokens } = options;
  need((prompt as string).length <= AI_REQUEST_LIMITS.promptChars, AI_REQUEST_MESSAGES.long);
  const out: AiTextRequest = { prompt: prompt as string, role: "plugins" };
  if (system !== undefined) {
    need(typeof system === "string", "The system text must be a string.");
    need(system.length <= AI_REQUEST_LIMITS.systemChars, AI_REQUEST_MESSAGES.long);
    out.system = system;
  }
  if (profile !== undefined) {
    need(isRecordId(profile), "The profile must be an id from ctx.ai.profiles().");
    out.profileId = profile;
  }
  if (maxOutputTokens !== undefined) {
    need(
      typeof maxOutputTokens === "number" && Number.isInteger(maxOutputTokens)
        && maxOutputTokens >= 1 && maxOutputTokens <= AI_REQUEST_LIMITS.maxOutputTokens,
      `maxOutputTokens is a whole number from 1 to ${AI_REQUEST_LIMITS.maxOutputTokens}.`,
    );
    out.maxOutputTokens = maxOutputTokens;
  }
  return out;
}

export type AiStreamAction =
  | { kind: "ignore" }
  | { kind: "delta"; delta: string; text: string }
  | { kind: "done"; text: string }
  | { kind: "fail"; message: string };

/** What one `ai:stream-event` means for the stream named `requestId`, which has received `text` so far. */
export function streamAction(requestId: string, text: string, event: AiStreamEvent): AiStreamAction {
  if (event.requestId !== requestId) return { kind: "ignore" };
  if (event.kind === "delta") return { kind: "delta", delta: event.text, text: text + event.text };
  if (event.kind === "end") return { kind: "done", text };
  return { kind: "fail", message: event.message };
}

/** `take` gives the function that frees the slot (safe to call twice), or null when all are in use. */
export function createStreamSlots(max: number = PLUGIN_STREAM_CAP): { take(): (() => void) | null } {
  let used = 0;
  return {
    take() {
      if (used >= max) return null;
      used++;
      let held = true;
      return () => { if (held) { held = false; used--; } };
    },
  };
}

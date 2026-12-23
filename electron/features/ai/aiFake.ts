// A stand-in model for captures and tests (APP_AI_FAKE, unpackaged builds only; see aiModels.ts): the AI SDK's mock
// with fixed answers and no network. Plain and streamed text, JSON when a call asks for it (the object a prompt
// names with FAKE_JSON_MARKER, else {}), and one round trip of the `list_projects` tool.
import { simulateReadableStream } from "ai";
import { MockLanguageModelV4 } from "ai/test";

/** In a prompt: `<<fake-json:{...}>>` is the reply to a call that asks for JSON. */
export const FAKE_JSON_MARKER = "<<fake-json:";
export const fakeJson = (value: unknown): string => `${FAKE_JSON_MARKER}${JSON.stringify(value)}>>`;

type CallOptions = MockLanguageModelV4["doGenerateCalls"][number];
type GenerateResult = Awaited<ReturnType<MockLanguageModelV4["doGenerate"]>>;
type StreamPart = Awaited<ReturnType<MockLanguageModelV4["doStream"]>>["stream"] extends ReadableStream<infer P> ? P : never;

const TOOL = "list_projects";

function textOf(message: CallOptions["prompt"][number] | undefined): string {
  if (!message) return "";
  if (typeof message.content === "string") return message.content;
  return message.content.map((part) => (part.type === "text" ? part.text : "")).join("");
}

/** The JSON after the marker: the text up to the first `>>` at which it parses. */
function markedJson(all: string): string {
  const at = all.indexOf(FAKE_JSON_MARKER);
  if (at === -1) return "{}";
  const rest = all.slice(at + FAKE_JSON_MARKER.length);
  for (let end = rest.indexOf(">>"); end !== -1; end = rest.indexOf(">>", end + 1)) {
    const json = rest.slice(0, end);
    try { JSON.parse(json); return json; } catch { /* a ">>" inside the JSON */ }
  }
  return "{}";
}

function reply(options: CallOptions): { text: string } | { toolCallId: string } {
  if (options.responseFormat?.type === "json") return { text: markedJson(options.prompt.map(textOf).join("\n")) };
  const last = options.prompt.at(-1);
  const user = textOf([...options.prompt].reverse().find((m) => m.role === "user"));
  const offered = options.tools?.some((t) => t.name === TOOL);
  if (offered && last?.role === "user" && user.toLowerCase().includes("projects")) {
    return { toolCallId: `fake-call-${options.prompt.length}` };
  }
  return { text: `Fake answer to: ${user.slice(0, 80)}` };
}

const usage: GenerateResult["usage"] = {
  inputTokens: { total: 10, noCache: 10, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 10, text: 10, reasoning: undefined },
};
const finish = (unified: "stop" | "tool-calls"): GenerateResult["finishReason"] => ({ unified, raw: undefined });
const toolCall = (toolCallId: string) => ({ type: "tool-call" as const, toolCallId, toolName: TOOL, input: "{}" });

function generate(options: CallOptions): GenerateResult {
  const r = reply(options);
  if ("toolCallId" in r) return { content: [toolCall(r.toolCallId)], finishReason: finish("tool-calls"), usage, warnings: [] };
  return { content: [{ type: "text", text: r.text }], finishReason: finish("stop"), usage, warnings: [] };
}

function parts(options: CallOptions): StreamPart[] {
  const r = reply(options);
  const start: StreamPart = { type: "stream-start", warnings: [] };
  if ("toolCallId" in r) return [start, toolCall(r.toolCallId), { type: "finish", finishReason: finish("tool-calls"), usage }];
  const deltas = r.text.match(/\s*\S+|\s+$/g) ?? [r.text];
  return [
    start,
    { type: "text-start", id: "text-1" },
    ...deltas.map((delta): StreamPart => ({ type: "text-delta", id: "text-1", delta })),
    { type: "text-end", id: "text-1" },
    { type: "finish", finishReason: finish("stop"), usage },
  ];
}

/** `delayMs` is the pause between streamed parts, long enough for a capture to catch an answer half written. */
export function fakeModel({ delayMs = 150 }: { delayMs?: number } = {}): MockLanguageModelV4 {
  return new MockLanguageModelV4({
    provider: "fake",
    modelId: "fake-model",
    doGenerate: async (options) => generate(options),
    doStream: async (options) => ({
      stream: simulateReadableStream({ chunks: parts(options), initialDelayInMs: delayMs, chunkDelayInMs: delayMs }),
    }),
  });
}

// The text of one research brief, as a source for `openTextStream`. No electron: the model call is handed in.
import { AI_ERROR_TEXT, AiError } from "../../aiCore";
import type { TextSource } from "../../text";
import { isContextOverflow, SHORT_ARTICLE_CHARS } from "./agentRunCore";
import { clipArticle, type Article } from "./researchCore";

export interface BriefInput {
  article: Article | null;
  runSignal: AbortSignal;   // the agent's generation: aborted when the agent is switched off (or import, reset)
  build(article: Article | null): { system: string; prompt: string };
  stream(request: { system: string; prompt: string; abortSignal: AbortSignal; onError: (error: Error) => void }):
    Promise<{ textStream: AsyncIterable<string> }>;
}

/** The stream, tried once more with a shorter article when the server says the prompt did not fit. */
export function briefSource({ article, runSignal, build, stream }: BriefInput): TextSource {
  return async ({ signal, onError }) => {
    const abortSignal = AbortSignal.any([signal, runSignal]);
    async function* text(): AsyncGenerator<string> {
      let read = article;
      for (let attempt = 0; ; attempt++) {
        const failures: Error[] = [];
        let sent = false;
        const { system, prompt } = build(read);
        const result = await stream({ system, prompt, abortSignal, onError: (e) => failures.push(e) });
        for await (const delta of result.textStream) { sent = true; yield delta; }
        // An aborted stream just ends; a brief cut off by the agent must not look complete.
        if (runSignal.aborted && !signal.aborted) { onError(new AiError(AI_ERROR_TEXT.stopped)); return; }
        const failure = failures[0];
        if (!failure) return;
        if (attempt === 0 && !sent && read && isContextOverflow(failure.message)) {
          read = clipArticle(read.text, SHORT_ARTICLE_CHARS);
          continue;
        }
        onError(failure);
        return;
      }
    }
    return { textStream: text() };
  };
}

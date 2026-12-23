import { describe, expect, it } from "vitest";
import { AI_ERROR_TEXT } from "../../electron/features/ai/aiCore";
import { briefSource } from "../../electron/features/ai/modules/newsAgent/briefSource";

/** Reads one brief of two deltas, running `between` after the first; the stream ends early when its signal aborts. */
async function read(between: (run: AbortController, page: AbortController) => void) {
  const run = new AbortController();
  const page = new AbortController();
  const source = briefSource({
    article: null,
    runSignal: run.signal,
    build: () => ({ system: "s", prompt: "p" }),
    stream: async ({ abortSignal }) => ({
      textStream: (async function* () {
        yield "one";
        if (!abortSignal.aborted) yield "two";
      })(),
    }),
  });
  const errors: string[] = [];
  const got: string[] = [];
  const { textStream } = await source({ signal: page.signal, onError: (e) => errors.push(e.message) });
  for await (const delta of textStream) {
    got.push(delta);
    if (got.length === 1) between(run, page);
  }
  return { got, errors };
}

describe("briefSource", () => {
  it("ends cleanly when the stream ends by itself", async () => {
    expect(await read(() => undefined)).toEqual({ got: ["one", "two"], errors: [] });
  });

  it("says a brief the agent cut off was stopped", async () => {
    expect(await read((run) => run.abort())).toEqual({ got: ["one"], errors: [AI_ERROR_TEXT.stopped] });
  });

  it("adds no error to the page's own stop", async () => {
    expect(await read((_run, page) => page.abort())).toEqual({ got: ["one"], errors: [] });
  });
});

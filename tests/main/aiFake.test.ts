import { Output, generateText, isStepCount, streamText, tool } from "ai";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { fakeJson, fakeModel } from "../../electron/features/ai/aiFake";

const model = () => fakeModel({ delayMs: 0 });

describe("fake model", () => {
  it("answers plain text with the start of the last question", async () => {
    const { text } = await generateText({ model: model(), prompt: "q".repeat(100) });
    expect(text).toBe(`Fake answer to: ${"q".repeat(80)}`);
  });

  it("streams the same text in several deltas", async () => {
    const result = streamText({ model: model(), prompt: "what is new today" });
    const deltas: string[] = [];
    for await (const d of result.textStream) deltas.push(d);
    expect(deltas.length).toBeGreaterThan(3);
    expect(deltas.join("")).toBe("Fake answer to: what is new today");
  });

  it("returns the JSON a prompt names", async () => {
    const schema = z.object({ a: z.string() });
    const { output } = await generateText({ model: model(), output: Output.object({ schema }), prompt: `x ${fakeJson({ a: "b >> c" })} y` });
    expect(output).toEqual({ a: "b >> c" });
  });

  it("returns {} for JSON with no marker", async () => {
    const { output } = await generateText({ model: model(), output: Output.object({ schema: z.object({}) }), prompt: "x" });
    expect(output).toEqual({});
  });

  it("makes one tool round trip when asked about projects", async () => {
    let ran = 0;
    const tools = { list_projects: tool({ inputSchema: z.object({}), execute: async () => { ran += 1; return []; } }) };
    for (const streamed of [false, true]) {
      const options = { model: model(), tools, stopWhen: isStepCount(5), prompt: "list my projects" };
      const text = streamed ? await streamText(options).text : (await generateText(options)).text;
      expect(text).toBe("Fake answer to: list my projects");
    }
    expect(ran).toBe(2);
  });
});

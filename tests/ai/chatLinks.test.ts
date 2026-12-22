import { readFileSync } from "node:fs";
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MessageContent } from "../../renderer/apps/chat/elements/message";
import { Response } from "../../renderer/apps/chat/elements/response";
import { httpsLinks, isHttpsHref } from "../../shared/ai/chatLinks";

const links = (...texts: string[]) => httpsLinks(texts);
const u = (n: number) => `https://e.com/${n}`;

/** The addresses of the link buttons the page draws for one message, in DOM order. */
function drawn(texts: string[]): string[] {
  const parts = texts.map((text, key) => createElement(Response, { key, onLinkClick: () => {}, children: text }));
  const html = renderToStaticMarkup(createElement(MessageContent, null, parts) as ReactElement);
  return [...html.matchAll(/<button[^>]*data-chat-link=""[^>]*title="([^"]*)"/g)].map((m) => m[1].replaceAll("&amp;", "&"));
}

const CASES: [string, string[], string[]][] = [
  ["markdown, bare and angle links", [`[a](${u(1)}) then ${u(2)} and <${u(3)}>.`], [u(1), u(2), u(3)]],
  ["duplicates keep their own numbers", [`[a](${u(1)}) [b](${u(1)})`, u(1)], [u(1), u(1), u(1)]],
  ["reference links, the definition far away", [`[a][r] and [r]\n\nmore text\n\nlast\n\n[r]: ${u(1)}`], [u(1), u(1)]],
  ["a definition does not reach another part", ["[a][r]", `[r]: ${u(1)}\n\n${u(2)}`], [u(2)]],
  ["code is skipped", [`\`${u(1)}\`\n\n\`\`\`\n${u(2)}\n\`\`\`\n\n    ${u(3)}\n\n${u(4)}`], [u(4)]],
  ["other schemes take no number", [`[a](http://e.com) www.e.com [b](mailto:a@e.com) [c](HTTPS://e.com) [d](/x) ${u(1)}`], [u(1)]],
  ["images are skipped, a linked image is not", [`![i](${u(1)}) [![i](${u(2)})](${u(3)})`], [u(3)]],
  ["raw HTML is text", [`<a href="${u(1)}">x</a>\n\n<div>\n<a href="${u(2)}">y</a>\n</div>\n\n[z](${u(3)})`], [u(3)]],
  ["tables, lists and quotes", [`| a |\n| - |\n| [x](${u(1)}) |\n\n- ${u(2)}\n\n> [y](${u(3)})`], [u(1), u(2), u(3)]],
  ["footnote links come after their part's text", [`a[^1] [b](${u(2)})\n\n[^1]: see ${u(1)}`, u(3)], [u(2), u(1), u(3)]],
  ["an unfinished link at the end is not one", [`${u(1)} and [a](${u(2)}`], [u(1)]],
  ["an unclosed code span at the end", [`${u(1)} and \`${u(2)}`], [u(1)]],
  ["punctuation and query strings", [`(see https://e.com/a_(b)). https://e.com/?q=1&r=2, "[t](https://e.com/a b)" https&#58;//e.com`], ["https://e.com/a_(b)", "https://e.com/?q=1&r=2", "https://e.com/a", "https://e.com"]],
];

describe("chat links", () => {
  it.each(CASES)("%s", (_name, texts, expected) => {
    expect(links(...texts)).toEqual(expected);
    expect(drawn(texts)).toEqual(expected);
  });

  it("has nothing for no links", () => {
    expect(links()).toEqual([]);
    expect(links("plain text", "")).toEqual([]);
  });

  it("knows an https address", () => {
    expect(isHttpsHref("https://e.com")).toBe(true);
    expect(isHttpsHref("http://e.com")).toBe(false);
    expect(isHttpsHref(undefined)).toBe(false);
  });
});

describe("the markdown parser main counts links with", () => {
  const deps = (path: string): Record<string, string> => JSON.parse(readFileSync(path, "utf8")).dependencies;

  it("is the version the page's renderer uses", () => {
    expect(deps("package.json").remend).toBe(deps("node_modules/streamdown/package.json").remend);
  });
});

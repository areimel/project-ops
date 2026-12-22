// Which links a chat message has, and in what order. The page hands main a link's number (`ai:chat-open-link`), so
// main must count exactly what the page draws (renderer/apps/chat/elements/response.tsx). The rule:
// - one count over the message's text parts, in part order, from 0; reasoning and tool parts are not counted;
// - a link counts when it would be drawn as an https button: markdown, reference, autolink and bare `https://`
//   links, and links in footnotes (drawn after the rest of their part). A repeated address counts every time;
// - nothing else counts or takes a number: other schemes (`http:`, `www.` text, `mailto:`), an uppercase `HTTPS:`
//   (the page's sanitizer strips it), links in code spans and blocks, images, raw HTML, unused definitions, and
//   a link still unfinished at the end of the text.
// Parsed with what Streamdown draws with (remend, remark-gfm, remark-rehype), not with regular expressions.
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import remarkRehype from "remark-rehype";
import remend from "remend";
import { unified } from "unified";

/** True for an address a chat link may be followed to. Anything else is drawn as plain text. */
export const isHttpsHref = (href: unknown): href is string => typeof href === "string" && /^https:\/\//i.test(href);

interface Node { tagName?: string; properties?: Record<string, unknown>; children?: Node[] }

const parser = () => unified().use(remarkParse).use(remarkGfm).use(remarkRehype);

function collect(node: Node, out: string[]): void {
  const href = node.tagName === "a" ? node.properties?.href : undefined;
  if (isHttpsHref(href) && href.startsWith("https:")) out.push(href);
  for (const child of node.children ?? []) collect(child, out);
}

/** The https links of a message's text parts, in the order the page numbers them. */
export function httpsLinks(markdownTexts: readonly string[]): string[] {
  const processor = parser();
  const out: string[] = [];
  for (const text of markdownTexts) {
    if (!text.includes("https:") && !text.includes("&")) continue;   // no way to spell an https link without either
    collect(processor.runSync(processor.parse(remend(text))) as unknown as Node, out);
  }
  return out;
}

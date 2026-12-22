// The readable text of a linked article, for the news agent's research. Pure (no electron, no network); it runs in
// the parse worker only (newsParseWorker.ts), because the page it reads is whatever a site sends. Text only, no
// markup: scripts, styles, navigation and forms are dropped, `<article>` or `<main>` is preferred, spaces are
// collapsed and paragraphs are kept apart by an empty line.
import { NodeType, parse as parseHtml, type HTMLElement, type Node } from "node-html-parser";

export const ARTICLE_MAX_CHARS = 200_000;   // the prompt cuts further (clipArticle)
const ARTICLE_MIN_CHARS = 200;              // a shorter <article> or <main> is a teaser card, not the story

const DROP = "script, style, noscript, template, nav, header, footer, aside, form, svg, iframe, button, select, dialog";
const BLOCKS = new Set((
  "address article blockquote body dd details div dl dt figcaption figure h1 h2 h3 h4 h5 h6 hr li main ol p pre section "
  + "summary table tbody tfoot thead tr ul"
).split(" "));

/** The element's text in document order. A loop with its own stack, so deep nesting cannot overflow the call stack. */
function blockText(root: HTMLElement): string {
  const out: string[] = [];
  const todo: (Node | string)[] = [root];
  let length = 0;
  while (todo.length > 0 && length < ARTICLE_MAX_CHARS * 2) {
    const next = todo.pop()!;
    if (typeof next === "string") { out.push(next); continue; }
    if (next.nodeType === NodeType.TEXT_NODE) {
      const t = next.text.replace(/\s+/g, " ");
      out.push(t);
      length += t.length;
      continue;
    }
    if (next.nodeType !== NodeType.ELEMENT_NODE) continue;
    const tag = ((next as HTMLElement).rawTagName ?? "").toLowerCase();
    if (tag === "br") { out.push("\n"); continue; }
    const around = BLOCKS.has(tag) ? "\n\n" : tag === "td" || tag === "th" ? " " : "";
    if (around) { out.push(tag === "li" ? "\n- " : around); todo.push(around); }
    for (let i = next.childNodes.length - 1; i >= 0; i--) todo.push(next.childNodes[i]!);
  }
  return out.join("")
    .replace(/[^\S\n]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/^-\n+/gm, "- ")   // <li><p>: the text joins its mark
    .trim();
}

/** The longest text among the elements matching `selector`, or "". */
function longest(root: HTMLElement, selector: string): string {
  let best = "";
  for (const el of root.querySelectorAll(selector).slice(0, 20)) {
    const t = blockText(el);
    if (t.length > best.length) best = t;
  }
  return best;
}

export function articleText(html: string): string {
  const root = parseHtml(html, { blockTextElements: { script: true, noscript: true, style: true } });
  for (const el of root.querySelectorAll(DROP)) el.remove();
  let found = longest(root, "article");
  if (found.length < ARTICLE_MIN_CHARS) found = longest(root, "main");
  if (found.length < ARTICLE_MIN_CHARS) found = blockText(root.querySelector("body") ?? root);
  return found.slice(0, ARTICLE_MAX_CHARS);
}

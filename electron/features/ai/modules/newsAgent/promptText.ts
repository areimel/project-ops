// Pure text helpers shared by the news agent's prompt builders: cutting, fencing untrusted text, fitting to a budget.
import { NEWS_AGENT_LIMITS } from "../../../../../shared/ai/newsAgent";
import { localDayKey } from "../../../../../shared/projects/record";
import type { NewsItemView } from "../../../../../shared/news/items";

// Character budgets of the user prompts (the owner context included), at about four characters a token. With its
// system prompt and its answer, triage fits an 8k context; a full report needs about 10k and a full article 12k.
export const OWNER_CONTEXT_CHARS = 2_800;
export const TRIAGE_PROMPT_CHARS = 14_000;
export const REPORT_PROMPT_CHARS = 20_000;
export const RESEARCH_PROMPT_CHARS = NEWS_AGENT_LIMITS.articleChars + 8_000;

const TITLE_CHARS = 200;
const TITLE_MIN_CHARS = 120;   // titles are never cut below this; the summaries give way instead
const DETAIL_MIN_CHARS = 40;   // a shorter rest of a summary says nothing, so it is left out

/** `s` cut to `max` characters at a word, with an ellipsis when something was cut. */
export function clip(s: string, max: number): string {
  if (s.length <= max) return s;
  const cut = s.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,;:.-]+$/, "")}…`;
}

/** Untrusted text between tags. A copy of the tag inside the text is defused, so the text cannot close its fence. */
export function fence(tag: string, body: string): string {
  const inside = body.replace(new RegExp(`<(?=\\s*/?\\s*${tag}\\b)`, "gi"), "‹");
  return `<${tag}>\n${inside}\n</${tag}>`;
}

/** The largest cap for which texts of these lengths, each cut to it, fit into `available` characters together. */
export function shareOut(lengths: readonly number[], available: number): number {
  let left = Math.max(0, available);
  const sorted = [...lengths].sort((a, b) => a - b);
  for (const [i, length] of sorted.entries()) {
    const share = Math.floor(left / (sorted.length - i));
    if (length > share) return share;
    left -= length;
  }
  return Number.MAX_SAFE_INTEGER;
}

export interface PromptRow { key: number; title: string; meta: string; detail: string }

/** Numbered rows ("[1] title", a line of facts, the text) that fit into `available` by cutting the texts first. */
export function renderRows(rows: readonly PromptRow[], available: number): string {
  const heads = (max: number): string[] => rows.map((r) => `[${r.key}] ${clip(r.title, max)}\n${r.meta}`);
  const size = (list: readonly string[]): number => list.reduce((n, s) => n + s.length + 2, 0);   // 2: line breaks
  let shown = heads(TITLE_CHARS);
  if (size(shown) > available) shown = heads(TITLE_MIN_CHARS);
  const cap = shareOut(rows.map((r) => r.detail.length), available - size(shown));
  return rows.map((r, i) => {
    const detail = cap >= DETAIL_MIN_CHARS || r.detail.length <= cap ? clip(r.detail, cap) : "";
    return detail === "" ? shown[i]! : `${shown[i]!}\n${detail}`;
  }).join("\n");
}

/** "GitHub status | incident, open | 2026-12-22" */
export function itemFacts(item: NewsItemView): string {
  return `${item.sourceName} | ${item.kind}${item.state ? `, ${item.state}` : ""} | ${localDayKey(item.publishedAt)}`;
}

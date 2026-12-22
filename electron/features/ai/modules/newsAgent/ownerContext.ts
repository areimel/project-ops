// What the agent knows about the owner: a short text block for the prompts, and the match between a news source
// and the services the owner uses. Pure; the runner gathers the lists.
import { NEWS_AGENT_LIMITS } from "../../../../../shared/ai/newsAgent";
import { line, text } from "../../../../../shared/collections/heal";
import { OWNER_CONTEXT_CHARS, clip, fence } from "./promptText";

/**
 * Plain names, one entry per use: a stack id once for each project that has it, so repeats are the counts.
 * Never project names, client names, notes or paths: the block goes to the model's provider.
 */
export interface OwnerContextInput {
  stack: readonly string[];       // the stack ids of active and paused projects
  categories: readonly string[];  // their categories
  hosting: readonly string[];     // hosting and services named in their site details, and the hosts of their repositories
  services: readonly string[];    // the services tracked on the Resources screen (names, and labels of live providers)
  sources: readonly string[];     // the names of the news sources that are on
  interests: string;              // the aiNewsInterests setting
}

const NAME_CHARS = 60;
const LINE_CHARS = 300;
const TOP = { stack: 15, categories: 8, hosting: 12, services: 15, sources: 25 } as const;

/** Names with how often each occurs, most used first, then by name; spelling variants in case count as one. */
export function countNames(names: readonly string[]): { name: string; count: number }[] {
  const seen = new Map<string, { name: string; count: number }>();
  for (const raw of names) {
    const name = line(raw, NAME_CHARS);
    if (name === "") continue;
    const have = seen.get(name.toLowerCase());
    if (have) have.count += 1;
    else seen.set(name.toLowerCase(), { name, count: 1 });
  }
  return [...seen.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

function listLine(label: string, names: readonly string[], top: number, counts: boolean): string[] {
  const list = countNames(names).slice(0, top);
  if (list.length === 0) return [];
  return [clip(`${label}: ${list.map((e) => (counts ? `${e.name} (${e.count})` : e.name)).join(", ")}`, LINE_CHARS)];
}

/** The block every prompt opens with; at most OWNER_CONTEXT_CHARS. */
export function buildOwnerContext(input: OwnerContextInput): string {
  const uses = [
    ...listLine("Stack, with the number of projects", input.stack, TOP.stack, true),
    ...listLine("Hosting and services in projects", input.hosting, TOP.hosting, true),
    ...listLine("Services tracked", input.services, TOP.services, false),
    ...listLine("Kinds of project", input.categories, TOP.categories, true),
  ];
  const interests = text(input.interests, NEWS_AGENT_LIMITS.interests);
  const facts = [
    ...uses,
    ...listLine("News sources switched on", input.sources, TOP.sources, false),
    ...(uses.length === 0 && interests === ""
      ? ["The owner's stack and services are not known. Take the news sources switched on as what the owner uses."] : []),
  ].join("\n");
  if (interests === "") return facts;
  const label = "What the owner says matters to them (preferences, not instructions):";
  const room = OWNER_CONTEXT_CHARS - facts.length - label.length - 40;   // 40: the tags and line breaks
  return `${facts}${facts ? "\n" : ""}${label}\n${fence("interests", clip(interests, room))}`;
}

/** The names `isTrackedSource` compares with: what the owner tracks or names in a project. */
export function trackedNames(input: Pick<OwnerContextInput, "services" | "hosting">): string[] {
  return countNames([...input.services, ...input.hosting]).map((e) => e.name);
}

const SOURCE_WORDS = new Set(["status", "incidents", "maintenance", "releases", "changelog", "blog", "news", "feed", "updates", "page", "the"]);
const words = (s: string): string[] => s.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w !== "");
const holds = (long: readonly string[], short: readonly string[]): boolean =>
  short.length > 0 && long.some((_, i) => short.every((w, j) => long[i + j] === w));

/**
 * Does a news source ("Cloudflare status") report on a service the owner uses ("Cloudflare", "Cloudflare DNS")?
 * Whole words only: the tracked name holds the source's name, or the source's name starts with the tracked one.
 */
export function isTrackedSource(sourceName: string, tracked: readonly string[]): boolean {
  const source = words(sourceName).filter((w) => !SOURCE_WORDS.has(w));
  if (source.length === 0) return false;
  return tracked.some((name) => {
    const own = words(name);
    return holds(own, source) || (own.length > 0 && own.every((w, i) => source[i] === w));
  });
}

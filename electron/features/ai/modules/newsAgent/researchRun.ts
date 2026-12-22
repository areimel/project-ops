// Research on one item, on demand: reads its linked article through the news fetch guard (parsed in the worker), then
// streams a sourced brief. An article that cannot be read is not a failure: the brief then uses the feed alone.
import type { NewsResearchSource } from "../../../../../shared/ai/newsAgent";
import { supersededError } from "../../../../../shared/superseded";
import { getItem } from "../../../../store/newsItems";
import { newsSourcesStore } from "../../../../store/newsSources";
import { log } from "../../../logger";
import { toItemView } from "../../../news/newsCore";
import { feed } from "../../../news/newsFeed";
import { fetchNewsText } from "../../../news/newsFetch";
import { newsHost } from "../../../news/newsGuard";
import { articleInWorker } from "../../../news/newsParse";
import { streamWith } from "../../aiRun";
import { openTextStream, type TextSource } from "../../text";
import { gatherContext, jobFor, type Job } from "./agentModel";
import { isContextOverflow, SHORT_ARTICLE_CHARS, SOURCES_KEPT } from "./agentRunCore";
import { agentOn, assertOn, startRun } from "./agentState";
import { clipArticle, pickRelated, researchSources, type Article } from "./researchCore";
import { researchPrompt } from "./researchPrompt";

const GONE_TEXT = "That news item is no longer there.";

/** What the last brief on an item numbered, so the page's list matches its text even after a refresh. */
const numbered = new Map<string, NewsResearchSource[]>();

export const resetResearch = (): void => numbered.clear();

function lookUp(itemId: string) {
  const item = getItem(itemId);
  if (!item) return null;
  const view = toItemView(item, newsSourcesStore().get(item.sourceId)?.name ?? "");
  return { url: item.url, view, related: pickRelated(view, feed().items) };
}

export function sourcesFor(itemId: string): NewsResearchSource[] {
  if (!agentOn()) return [];
  const kept = numbered.get(itemId);
  if (kept) return kept;
  const found = lookUp(itemId);
  return found ? researchSources(found.view, found.related) : [];
}

function remember(itemId: string, list: NewsResearchSource[]): void {
  numbered.delete(itemId);
  numbered.set(itemId, list);
  if (numbered.size > SOURCES_KEPT) numbered.delete(numbered.keys().next().value!);
}

/** null when there is no link or it cannot be fetched or read. */
async function readArticle(url: string | null, signal: AbortSignal): Promise<Article | null> {
  if (!url) return null;
  try {
    const html = await fetchNewsText({ url, headers: { Accept: "text/html" } }, signal);
    return clipArticle(await articleInWorker(html, signal));
  } catch {
    if (!signal.aborted) log.warn("ai-news", `An article could not be read (${newsHost(url)}).`);
    return null;
  }
}

/** The stream, tried once more with a shorter article when the server says the prompt did not fit. */
function briefSource(job: Job, article: Article | null, build: (a: Article | null) => { system: string; prompt: string }): TextSource {
  return async ({ signal, onError }) => {
    async function* text(): AsyncGenerator<string> {
      let read = article;
      for (let attempt = 0; ; attempt++) {
        const failures: Error[] = [];
        let sent = false;
        const { system, prompt } = build(read);
        const result = await streamWith(job.target, { system, prompt, abortSignal: signal, onError: (e) => failures.push(e) });
        for await (const delta of result.textStream) { sent = true; yield delta; }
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

/** Resolves once the stream is accepted; the markdown then arrives on `ai:stream-event`. */
export async function research(requestId: string, itemId: string): Promise<void> {
  assertOn();
  const run = startRun();
  await openTextStream(requestId, async (signal) => {
    const found = lookUp(itemId);                       // before any await: `sourcesFor` numbers the same list
    if (!found) throw new Error(GONE_TEXT);
    const { url, view, related } = found;
    remember(itemId, researchSources(view, related));
    const job = await jobFor("news-research");
    const article = await readArticle(url, AbortSignal.any([signal, run.signal]));
    if (!run.current()) throw supersededError();
    const { context } = gatherContext();
    const now = Date.now();
    log.info("ai-news", `Research: ${article ? "article read" : "feed text only"}, ${related.length} related (${job.host}).`);
    return briefSource(job, article, (a) => researchPrompt(context, view, a, related, now));
  });
}

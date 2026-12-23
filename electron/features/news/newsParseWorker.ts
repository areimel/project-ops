// The worker side of newsParse.ts: one parse, then it ends. It runs the adapter on text from the internet, off the
// main thread, so a document that makes a parser slow can be stopped. Bundled as its own file (scripts/build-electron.mjs).
// Its other job is the readable text of one article (newsArticle.ts), for the news agent.
import { parentPort, workerData } from "node:worker_threads";
import type { RawNewsItem } from "../../../shared/news/items";
import { ADAPTERS } from "./adapters";
import { NewsParseError, type NewsAdapterSource } from "./adapters/types";
import { articleText } from "./newsArticle";

export interface ParseJob { bodies: string[]; source: NewsAdapterSource; now: number }
export type ParseAnswer = { ok: true; items: RawNewsItem[] } | { ok: false; parse: boolean; message: string };

export interface ArticleJob { article: string }
export type ArticleAnswer = { ok: true; text: string } | Extract<ParseAnswer, { ok: false }>;

const job = workerData as ParseJob | ArticleJob;
let answer: ParseAnswer | ArticleAnswer;
try {
  answer = "article" in job
    ? { ok: true, text: articleText(job.article) }
    : { ok: true, items: ADAPTERS[job.source.kind].parse(job.bodies, job.source, job.now) };
} catch (e) {
  answer = { ok: false, parse: e instanceof NewsParseError, message: e instanceof Error ? e.message : "" };
}
parentPort?.postMessage(answer);

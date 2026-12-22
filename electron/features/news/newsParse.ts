// Parses a source's answers in a worker thread. The parsers are synchronous and their input is whatever a site
// sends: a page of deeply nested, unclosed tags can keep the HTML parser busy for minutes, and nothing can interrupt
// that on the main thread (it would freeze the window, IPC and quit). A worker can be terminated: after
// PARSE_TIMEOUT_MS, or when the caller's signal aborts (a deadline, a superseded run, shutdown).
import { join } from "node:path";
import { Worker } from "node:worker_threads";
import type { RawNewsItem } from "../../../shared/news/items";
import { NewsParseError, type NewsAdapterSource } from "./adapters/types";
import type { ArticleAnswer, ArticleJob, ParseAnswer, ParseJob } from "./newsParseWorker";
import { PARSE_MEMORY_MB, PARSE_TIMEOUT_MS, SLOW_PARSE_TEXT } from "./newsRunCore";

// Beside main.js in dist-electron. In a packaged app the worker file is kept outside the archive (asarUnpack).
const WORKER_FILE = join(__dirname, "newsParseWorker.js").replace(/app\.asar([\\/])/, "app.asar.unpacked$1");

/** `source` is copied key by key so nothing but the adapter's fields crosses to the worker. */
export function parseInWorker(bodies: readonly string[], source: NewsAdapterSource, now: number, signal: AbortSignal): Promise<RawNewsItem[]> {
  const job: ParseJob = {
    bodies: [...bodies], now,
    source: {
      kind: source.kind, url: source.url, api: source.api, itemsAt: source.itemsAt, titleAt: source.titleAt,
      linkAt: source.linkAt, dateAt: source.dateAt, summaryAt: source.summaryAt,
    },
  };
  return runJob(job, signal, (answer: ParseAnswer & { ok: true }) => answer.items);
}

/** The readable text of an article's HTML (newsArticle.ts), under the same deadline as a parse. */
export function articleInWorker(html: string, signal: AbortSignal): Promise<string> {
  return runJob({ article: html }, signal, (answer: ArticleAnswer & { ok: true }) => answer.text);
}

/** One job in a worker of its own, which is terminated when it answers, is too slow or is aborted. */
function runJob<A extends { ok: true }, T>(job: ParseJob | ArticleJob, signal: AbortSignal, pick: (answer: A) => T): Promise<T> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) { reject(new DOMException("aborted", "AbortError")); return; }
    const worker = new Worker(WORKER_FILE, { workerData: job, resourceLimits: { maxOldGenerationSizeMb: PARSE_MEMORY_MB } });
    let settled = false;
    const finish = (fn: () => void): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal.removeEventListener("abort", onAbort);
      void worker.terminate();
      fn();
    };
    const onAbort = (): void => finish(() => reject(new DOMException("aborted", "AbortError")));
    const timer = setTimeout(() => finish(() => reject(new NewsParseError(SLOW_PARSE_TEXT))), PARSE_TIMEOUT_MS);
    signal.addEventListener("abort", onAbort, { once: true });
    worker.once("message", (answer: A | { ok: false; parse: boolean; message: string }) => finish(() => {
      if (answer.ok) resolve(pick(answer));
      else reject(answer.parse ? new NewsParseError(answer.message) : new Error("parse failed"));
    }));
    worker.once("error", () => finish(() => reject(new NewsParseError(SLOW_PARSE_TEXT))));   // out of memory included
    worker.once("exit", () => finish(() => reject(new Error("parse ended early"))));
  });
}

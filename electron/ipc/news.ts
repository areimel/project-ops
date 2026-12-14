import type { NewsSourcePatch } from "../../shared/news/sources";
import { feed, listSources, markSeen, openItem, createSource, removeSource, testSource, updateSource } from "../features/news/news";
import { refresh, refreshState } from "../features/news/newsRun";
import { handle, type Check } from "./handle";
import { v } from "./validate";

// The patch is the one raw argument (create, update, test) and goes straight into healNewsSourcePatch
// (features/news/news.ts), which also checks the address. Everything else addresses a source or item by record id.
const patch = v.raw as Check<NewsSourcePatch>;

export function register(): void {
  handle("news:sources", v.none, () => listSources());
  handle("news:source-create", v.args(patch), (raw) => createSource(raw));
  handle("news:source-update", v.args(v.recordId, patch), (id, raw) => updateSource(id, raw));
  handle("news:source-remove", v.args(v.recordId), (id) => removeSource(id));
  handle("news:source-test", v.args(patch), (raw) => testSource(raw));
  handle("news:items", v.none, () => feed());
  handle("news:refresh", v.args(v.nullable(v.recordId)), (id) => refresh(id));
  handle("news:refresh-state", v.none, () => refreshState());
  handle("news:open", v.args(v.recordId), (id) => openItem(id));
  handle("news:mark-seen", v.none, () => markSeen());
}

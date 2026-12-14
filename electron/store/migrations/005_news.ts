// Schema 005. The Resources screen's news sources (a collection) and the cache of items read from them (main-only; never exported).
import type { Migration } from "./index";

const ID = "id TEXT PRIMARY KEY CHECK (length(id) = 16)";
const STAMPS = "created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, position INTEGER NOT NULL";
const AT = (name: string): string => `${name} TEXT NOT NULL DEFAULT '' CHECK (length(${name}) <= 200)`;

const sql = `
CREATE TABLE news_sources (
  ${ID}, ${STAMPS},
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 60),
  kind TEXT NOT NULL CHECK (kind IN ('rss', 'json', 'api', 'scrape')),
  url TEXT NOT NULL CHECK (length(url) BETWEEN 1 AND 2048),
  preset TEXT NOT NULL DEFAULT '' CHECK (length(preset) <= 40),
  enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
  item_kind TEXT NOT NULL DEFAULT 'auto' CHECK (item_kind IN ('auto', 'incident', 'maintenance', 'release', 'announcement')),
  api TEXT NOT NULL DEFAULT '' CHECK (api IN ('', 'statuspage', 'github-releases')),
  ${AT("items_at")}, ${AT("title_at")}, ${AT("link_at")}, ${AT("date_at")}, ${AT("summary_at")},
  last_error TEXT CHECK (last_error IS NULL OR length(last_error) <= 200),
  last_fetched_at INTEGER
);

CREATE TABLE news_items (
  id TEXT PRIMARY KEY CHECK (length(id) = 16),
  source_id TEXT NOT NULL REFERENCES news_sources(id) ON DELETE CASCADE,
  guid TEXT NOT NULL,
  title TEXT NOT NULL,
  url TEXT,
  summary TEXT NOT NULL DEFAULT '',
  kind TEXT NOT NULL CHECK (kind IN ('incident', 'maintenance', 'release', 'announcement')),
  state TEXT CHECK (state IS NULL OR state IN ('open', 'resolved')),
  published_at INTEGER NOT NULL,
  fetched_at INTEGER NOT NULL
);
CREATE INDEX news_items_published ON news_items(published_at DESC);
CREATE INDEX news_items_source ON news_items(source_id);
`;

export const NEWS: Migration = { version: 5, name: "news", sql };

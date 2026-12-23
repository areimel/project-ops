// Schema 007. The AI integration: connection profiles (a collection) with their encrypted keys, saved chat
// conversations, and the news agent's assessments and daily reports (caches: main only, never exported).
import type { Migration } from "./index";

const ID = "id TEXT PRIMARY KEY CHECK (length(id) = 16)";
const STAMPS = "created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, position INTEGER NOT NULL";

const sql = `
CREATE TABLE ai_profiles (
  ${ID}, ${STAMPS},
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 60),
  provider TEXT NOT NULL CHECK (provider IN ('openai-compatible', 'anthropic', 'openai', 'google')),
  preset TEXT NOT NULL DEFAULT '' CHECK (length(preset) <= 40),
  base_url TEXT NOT NULL DEFAULT '' CHECK (length(base_url) <= 2048),
  model TEXT NOT NULL CHECK (length(model) BETWEEN 1 AND 120),
  temperature REAL CHECK (temperature IS NULL OR temperature BETWEEN 0 AND 2),
  max_output_tokens INTEGER CHECK (max_output_tokens IS NULL OR max_output_tokens BETWEEN 1 AND 200000)
);

CREATE TABLE ai_profile_keys (
  profile_id TEXT PRIMARY KEY REFERENCES ai_profiles(id) ON DELETE CASCADE,
  cipher BLOB NOT NULL
);

CREATE TABLE ai_conversations (
  ${ID},
  title TEXT NOT NULL DEFAULT '' CHECK (length(title) <= 80),
  profile_id TEXT,                       -- a plain reference: the conversation outlives its profile
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX ai_conversations_updated ON ai_conversations(updated_at DESC);

CREATE TABLE ai_messages (
  id TEXT NOT NULL CHECK (length(id) BETWEEN 1 AND 64),
  conversation_id TEXT NOT NULL REFERENCES ai_conversations(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
  parts TEXT NOT NULL,                   -- JSON: the UIMessage parts
  created_at INTEGER NOT NULL,
  PRIMARY KEY (conversation_id, id)
);
CREATE INDEX ai_messages_order ON ai_messages(conversation_id, position);

CREATE TABLE news_assessments (
  item_id TEXT PRIMARY KEY REFERENCES news_items(id) ON DELETE CASCADE,
  relevance INTEGER NOT NULL CHECK (relevance BETWEEN 0 AND 100),
  importance TEXT NOT NULL CHECK (importance IN ('alert', 'notable', 'routine', 'noise')),
  reason TEXT NOT NULL DEFAULT '' CHECK (length(reason) <= 200),
  summary TEXT NOT NULL DEFAULT '' CHECK (length(summary) <= 400),
  assessed_at INTEGER NOT NULL
);

CREATE TABLE ai_reports (
  day TEXT PRIMARY KEY CHECK (length(day) = 10),   -- local calendar day YYYY-MM-DD
  created_at INTEGER NOT NULL,
  json TEXT NOT NULL                               -- the NewsReport
);
`;

export const AI: Migration = { version: 7, name: "ai", sql };

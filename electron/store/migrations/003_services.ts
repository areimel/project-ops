// Schema 003. The Resources screen's services, their meters, and the encrypted API tokens (main-only; never exported).
import type { Migration } from "./index";

const ID = "id TEXT PRIMARY KEY CHECK (length(id) = 16)";
const STAMPS = "created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, position INTEGER NOT NULL";
const DATE = (name: string): string => `${name} TEXT CHECK (${name} IS NULL OR (length(${name}) = 10 AND ${name} GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'))`;

const sql = `
CREATE TABLE services (
  ${ID}, ${STAMPS},
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 60),
  provider TEXT NOT NULL CHECK (provider IN ('github', 'cloudflare', 'custom')),
  account TEXT NOT NULL DEFAULT '' CHECK (length(account) <= 100),
  account_kind TEXT NOT NULL DEFAULT 'user' CHECK (account_kind IN ('user', 'org')),
  url TEXT CHECK (url IS NULL OR length(url) BETWEEN 1 AND 2048),
  plan TEXT NOT NULL DEFAULT '' CHECK (length(plan) <= 40),
  ${DATE("renewal")},
  notes TEXT NOT NULL DEFAULT '' CHECK (length(notes) <= 2000),
  last_error TEXT CHECK (last_error IS NULL OR length(last_error) <= 200),
  last_fetched_at INTEGER
);

CREATE TABLE service_meters (
  service_id TEXT NOT NULL REFERENCES services(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  key TEXT NOT NULL CHECK (length(key) BETWEEN 1 AND 32),
  label TEXT NOT NULL CHECK (length(label) BETWEEN 1 AND 40),
  unit TEXT NOT NULL DEFAULT '' CHECK (length(unit) <= 16),
  period TEXT NOT NULL CHECK (period IN ('day', 'month', 'none')),
  used REAL,
  limit_value REAL,
  source TEXT NOT NULL CHECK (source IN ('live', 'manual')),
  fetched_at INTEGER,
  PRIMARY KEY (service_id, position)
) WITHOUT ROWID;

CREATE TABLE service_tokens (
  service_id TEXT PRIMARY KEY REFERENCES services(id) ON DELETE CASCADE,
  cipher BLOB NOT NULL
) WITHOUT ROWID;
`;

export const SERVICES: Migration = { version: 3, name: "services", sql };

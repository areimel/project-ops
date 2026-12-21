// Schema 006. Installed plugins (one row each) and the small JSON blob a plugin may keep. Main only.
import type { Migration } from "./index";

const sql = `
CREATE TABLE plugins (
  id TEXT PRIMARY KEY CHECK (length(id) BETWEEN 2 AND 32),
  enabled INTEGER NOT NULL DEFAULT 0 CHECK (enabled IN (0, 1)),
  source TEXT NOT NULL DEFAULT 'folder' CHECK (source IN ('folder', 'community')),
  version TEXT NOT NULL DEFAULT '' CHECK (length(version) <= 64),
  installed_at INTEGER NOT NULL,
  last_error TEXT NOT NULL DEFAULT '' CHECK (length(last_error) <= 500),
  starting INTEGER NOT NULL DEFAULT 0 CHECK (starting IN (0, 1)),
  code_ok INTEGER NOT NULL DEFAULT 0 CHECK (code_ok IN (0, 1))   -- the owner agreed this plugin may run code
);

CREATE TABLE plugin_data (
  plugin_id TEXT PRIMARY KEY REFERENCES plugins(id) ON DELETE CASCADE,
  json TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
`;

export const PLUGINS: Migration = { version: 6, name: "plugins", sql };

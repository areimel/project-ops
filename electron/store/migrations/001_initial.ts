// Schema 001. CHECKs mirror the heal() rules in shared/ (lengths count characters, so they are never stricter
// than the UTF-16 limits there); heal() stays the one source of field rules.
import type { Migration } from "./index";

const ID = "id TEXT PRIMARY KEY CHECK (length(id) = 16)";
const STAMPS = "created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, position INTEGER NOT NULL";
const BOOL = (name: string, extra = "NOT NULL DEFAULT 0"): string => `${name} INTEGER ${extra} CHECK (${name} IN (0, 1))`;
const DATE = (name: string): string => `${name} TEXT CHECK (${name} IS NULL OR (length(${name}) = 10 AND ${name} GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'))`;
const PID = "project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE";

const sql = `
CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL) WITHOUT ROWID;
CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL) WITHOUT ROWID;

CREATE TABLE scan_roots (
  ${ID}, ${STAMPS},
  path TEXT NOT NULL CHECK (length(path) BETWEEN 1 AND 4096)
);

CREATE TABLE projects (
  ${ID}, ${STAMPS},
  path TEXT NOT NULL CHECK (length(path) BETWEEN 1 AND 4096),
  origin TEXT NOT NULL CHECK (origin IN ('scan', 'manual')),
  root_id TEXT CHECK (root_id IS NULL OR length(root_id) = 16),
  ${BOOL("missing")},
  ${BOOL("hidden")},
  name TEXT CHECK (name IS NULL OR length(name) BETWEEN 1 AND 120),
  description TEXT CHECK (description IS NULL OR length(description) BETWEEN 1 AND 500),
  category TEXT NOT NULL DEFAULT '' CHECK (length(category) <= 48),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'archived')),
  ${BOOL("pinned")},
  last_opened_at INTEGER
);
CREATE INDEX projects_path ON projects(path);
CREATE INDEX projects_root_id ON projects(root_id);
CREATE INDEX projects_category ON projects(category);
CREATE INDEX projects_status ON projects(status);

CREATE TABLE project_tags (
  ${PID}, position INTEGER NOT NULL, tag TEXT NOT NULL CHECK (length(tag) BETWEEN 1 AND 32),
  PRIMARY KEY (project_id, position)
) WITHOUT ROWID;
CREATE INDEX project_tags_tag ON project_tags(tag);

CREATE TABLE project_links (
  ${PID}, key TEXT NOT NULL CHECK (key IN ('repo', 'site', 'docs')),
  url TEXT NOT NULL CHECK (length(url) BETWEEN 1 AND 2048),
  PRIMARY KEY (project_id, key)
) WITHOUT ROWID;

CREATE TABLE project_sites (
  project_id TEXT PRIMARY KEY REFERENCES projects(id) ON DELETE CASCADE,
  client TEXT NOT NULL DEFAULT '' CHECK (length(client) <= 80),
  hosting TEXT NOT NULL DEFAULT '' CHECK (length(hosting) <= 48),
  ${DATE("launch_date")},
  notes TEXT NOT NULL DEFAULT '' CHECK (length(notes) <= 4000)
) WITHOUT ROWID;

CREATE TABLE project_services (
  ${PID}, position INTEGER NOT NULL, service TEXT NOT NULL CHECK (length(service) BETWEEN 1 AND 40),
  PRIMARY KEY (project_id, position)
) WITHOUT ROWID;

CREATE TABLE project_scans (
  project_id TEXT PRIMARY KEY REFERENCES projects(id) ON DELETE CASCADE,
  name TEXT CHECK (name IS NULL OR length(name) BETWEEN 1 AND 120),
  description TEXT CHECK (description IS NULL OR length(description) BETWEEN 1 AND 500),
  repo_url TEXT CHECK (repo_url IS NULL OR length(repo_url) BETWEEN 1 AND 2048),
  branch TEXT CHECK (branch IS NULL OR length(branch) BETWEEN 1 AND 255),
  last_commit_at INTEGER,
  ${BOOL("dirty", "")},
  scanned_at INTEGER
) WITHOUT ROWID;

CREATE TABLE project_stack (
  ${PID}, position INTEGER NOT NULL, stack_id TEXT NOT NULL CHECK (length(stack_id) BETWEEN 1 AND 32),
  PRIMARY KEY (project_id, position)
) WITHOUT ROWID;

CREATE TABLE project_commit_days (
  ${PID},
  day TEXT NOT NULL CHECK (length(day) = 10 AND day GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  count INTEGER NOT NULL CHECK (count >= 1),
  PRIMARY KEY (project_id, day)
) WITHOUT ROWID;
CREATE INDEX project_commit_days_day ON project_commit_days(day);

CREATE TABLE resource_links (
  ${ID}, ${STAMPS},
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 60),
  url TEXT NOT NULL CHECK (length(url) BETWEEN 1 AND 2048),
  group_name TEXT NOT NULL DEFAULT '' CHECK (length(group_name) <= 40)
);

CREATE TABLE notes (
  ${ID}, ${STAMPS},
  kind TEXT NOT NULL CHECK (kind IN ('todo', 'note')),
  text TEXT NOT NULL CHECK (length(text) BETWEEN 1 AND 2000),
  ${BOOL("done")},
  CHECK (kind = 'todo' OR done = 0)
);

CREATE TABLE tasks (
  ${ID}, ${STAMPS},
  title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 200),
  notes TEXT NOT NULL DEFAULT '' CHECK (length(notes) <= 4000),
  status TEXT NOT NULL DEFAULT 'todo' CHECK (status IN ('backlog', 'todo', 'doing', 'done')),
  priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high')),
  ${DATE("due")},
  project_id TEXT CHECK (project_id IS NULL OR length(project_id) = 16)
);
CREATE INDEX tasks_project_id ON tasks(project_id);
CREATE INDEX tasks_status ON tasks(status);

CREATE TABLE task_tags (
  task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  position INTEGER NOT NULL, tag TEXT NOT NULL CHECK (length(tag) BETWEEN 1 AND 32),
  PRIMARY KEY (task_id, position)
) WITHOUT ROWID;
CREATE INDEX task_tags_tag ON task_tags(tag);
`;

export const INITIAL: Migration = { version: 1, name: "initial", sql };

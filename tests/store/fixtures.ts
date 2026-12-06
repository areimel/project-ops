// Sample collection specs for the generic store tests. They stand in for a real app's specs.
import type { CollectionSpec } from "../../shared/collections/base";
import { bool, isObject, isoDate, str } from "../../shared/collections/heal";

export interface TaskFields { title: string; done: boolean; due: string | null }
export const tasks: CollectionSpec<TaskFields> = {
  name: "tasks", version: 1, max: 2000,
  heal: (raw) => {
    if (!isObject(raw)) return null;
    const title = str(raw.title, 500);
    if (title.trim() === "") return null;   // a task without a title is unusable
    return { title, done: bool(raw.done, false), due: isoDate(raw.due) };
  },
};

export interface NoteFields { title: string; body: string; pinned: boolean }
export const notes: CollectionSpec<NoteFields> = {
  name: "notes", version: 1, max: 1000,
  heal: (raw) => isObject(raw)
    ? { title: str(raw.title, 200), body: str(raw.body, 100_000), pinned: bool(raw.pinned, false) }
    : null,
};

// Tables for the fixture specs above (SQL backend tests). Test-only: the real schema is electron/store/migrations.
import type { Migration } from "../../electron/store/migrations";
import type { TableDef } from "../../electron/store/sql/tableDef";

export const FIXTURE_MIGRATION: Migration = {
  version: 1, name: "fixtures",
  sql: `
CREATE TABLE fixture_tasks (
  id TEXT PRIMARY KEY, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, position INTEGER NOT NULL,
  title TEXT NOT NULL, done INTEGER NOT NULL, due TEXT
);
CREATE TABLE fixture_notes (
  id TEXT PRIMARY KEY, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, position INTEGER NOT NULL,
  title TEXT NOT NULL, body TEXT NOT NULL, pinned INTEGER NOT NULL
);`,
};

export const FIXTURE_DEFS: { tasks: TableDef; notes: TableDef } = {
  tasks: {
    table: "fixture_tasks", fk: "task_id", children: [],
    cols: [
      { column: "title", path: "title", type: "text" },
      { column: "done", path: "done", type: "bool" },
      { column: "due", path: "due", type: "text" },
    ],
  },
  notes: {
    table: "fixture_notes", fk: "note_id", children: [],
    cols: [
      { column: "title", path: "title", type: "text" },
      { column: "body", path: "body", type: "text" },
      { column: "pinned", path: "pinned", type: "bool" },
    ],
  },
};

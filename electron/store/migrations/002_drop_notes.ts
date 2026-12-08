// Schema 002. The dashboard notes feature is gone: its table is dropped (existing notes are not kept).
import type { Migration } from "./index";

export const DROP_NOTES: Migration = { version: 2, name: "drop_notes", sql: "DROP TABLE IF EXISTS notes;" };

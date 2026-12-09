// Schema 004. A global serial number per project (1..9999), backfilled in creation order.
// The index is plain, not UNIQUE: assignSerials (shared/projects/serial.ts) owns uniqueness, because sqlIo row
// diffs during an import could trip a UNIQUE index in the middle of a transaction.
import type { Migration } from "./index";

const sql = `
ALTER TABLE projects ADD COLUMN serial INTEGER CHECK (serial IS NULL OR serial BETWEEN 1 AND 9999);

UPDATE projects SET serial = (
  SELECT n FROM (SELECT id, ROW_NUMBER() OVER (ORDER BY created_at, position) AS n FROM projects) r WHERE r.id = projects.id
);

CREATE INDEX projects_serial ON projects(serial);
`;

export const PROJECT_SERIALS: Migration = { version: 4, name: "project_serials", sql };

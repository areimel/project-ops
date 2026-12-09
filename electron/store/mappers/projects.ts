import type { TableDef } from "../sql/tableDef";

export const projectsDef: TableDef = {
  table: "projects",
  fk: "project_id",
  cols: [
    { column: "path", path: "path", type: "text" },
    { column: "origin", path: "origin", type: "text" },
    { column: "root_id", path: "rootId", type: "text" },
    { column: "missing", path: "missing", type: "bool" },
    { column: "hidden", path: "hidden", type: "bool" },
    { column: "name", path: "name", type: "text" },
    { column: "description", path: "description", type: "text" },
    { column: "category", path: "category", type: "text" },
    { column: "status", path: "status", type: "text" },
    { column: "pinned", path: "pinned", type: "bool" },
    { column: "last_opened_at", path: "lastOpenedAt", type: "int" },
    { column: "serial", path: "serialNo", type: "int" },
  ],
  // A row child comes before the lists nested under it.
  children: [
    {
      kind: "row", table: "project_sites", path: "site",
      cols: [
        { column: "client", path: "client", type: "text" },
        { column: "hosting", path: "hosting", type: "text" },
        { column: "launch_date", path: "launchDate", type: "text" },
        { column: "notes", path: "notes", type: "text" },
      ],
    },
    { kind: "list", table: "project_services", path: "site.services", column: "service" },
    {
      kind: "row", table: "project_scans", path: "scan",
      cols: [
        { column: "name", path: "name", type: "text" },
        { column: "description", path: "description", type: "text" },
        { column: "repo_url", path: "repoUrl", type: "text" },
        { column: "branch", path: "branch", type: "text" },
        { column: "last_commit_at", path: "lastCommitAt", type: "int" },
        { column: "dirty", path: "dirty", type: "bool" },
        { column: "scanned_at", path: "scannedAt", type: "int" },
      ],
    },
    { kind: "list", table: "project_stack", path: "scan.stack", column: "stack_id" },
    { kind: "tuples", table: "project_commit_days", path: "scan.commitDays", cols: [{ column: "day", type: "text" }, { column: "count", type: "int" }] },
    { kind: "list", table: "project_tags", path: "tags", column: "tag" },
    { kind: "map", table: "project_links", path: "links", keyColumn: "key", valueColumn: "url" },
  ],
};

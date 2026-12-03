import type { TableDef } from "../sql/tableDef";

export const tasksDef: TableDef = {
  table: "tasks", fk: "task_id",
  cols: [
    { column: "title", path: "title", type: "text" },
    { column: "notes", path: "notes", type: "text" },
    { column: "status", path: "status", type: "text" },
    { column: "priority", path: "priority", type: "text" },
    { column: "due", path: "due", type: "text" },
    { column: "project_id", path: "projectId", type: "text" },
  ],
  children: [{ kind: "list", table: "task_tags", path: "tags", column: "tag" }],
};

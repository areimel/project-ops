import type { TableDef } from "../sql/tableDef";

export const notesDef: TableDef = {
  table: "notes", fk: "note_id", children: [],
  cols: [
    { column: "kind", path: "kind", type: "text" },
    { column: "text", path: "text", type: "text" },
    { column: "done", path: "done", type: "bool" },
  ],
};

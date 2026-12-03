import type { TableDef } from "../sql/tableDef";

export const rootsDef: TableDef = {
  table: "scan_roots", fk: "root_id", children: [],
  cols: [{ column: "path", path: "path", type: "text" }],
};

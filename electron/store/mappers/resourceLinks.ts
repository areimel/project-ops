import type { TableDef } from "../sql/tableDef";

export const resourceLinksDef: TableDef = {
  table: "resource_links", fk: "link_id", children: [],
  cols: [
    { column: "name", path: "name", type: "text" },
    { column: "url", path: "url", type: "text" },
    { column: "group_name", path: "group", type: "text" },
  ],
};

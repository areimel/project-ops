import type { TableDef } from "../sql/tableDef";

export const servicesDef: TableDef = {
  table: "services", fk: "service_id",
  cols: [
    { column: "name", path: "name", type: "text" },
    { column: "provider", path: "provider", type: "text" },
    { column: "account", path: "account", type: "text" },
    { column: "account_kind", path: "accountKind", type: "text" },
    { column: "url", path: "url", type: "text" },
    { column: "plan", path: "plan", type: "text" },
    { column: "renewal", path: "renewal", type: "text" },
    { column: "notes", path: "notes", type: "text" },
    { column: "last_error", path: "lastError", type: "text" },
    { column: "last_fetched_at", path: "lastFetchedAt", type: "int" },
  ],
  children: [{
    kind: "objects", table: "service_meters", path: "meters",
    cols: [
      { column: "key", path: "key", type: "text" },
      { column: "label", path: "label", type: "text" },
      { column: "unit", path: "unit", type: "text" },
      { column: "period", path: "period", type: "text" },
      { column: "used", path: "used", type: "int" },
      { column: "limit_value", path: "limit", type: "int" },
      { column: "source", path: "source", type: "text" },
      { column: "fetched_at", path: "fetchedAt", type: "int" },
    ],
  }],
};

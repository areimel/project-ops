import type { TableDef } from "../sql/tableDef";

export const newsSourcesDef: TableDef = {
  table: "news_sources", fk: "source_id",
  cols: [
    { column: "name", path: "name", type: "text" },
    { column: "kind", path: "kind", type: "text" },
    { column: "url", path: "url", type: "text" },
    { column: "preset", path: "preset", type: "text" },
    { column: "enabled", path: "enabled", type: "bool" },
    { column: "item_kind", path: "itemKind", type: "text" },
    { column: "api", path: "api", type: "text" },
    { column: "items_at", path: "itemsAt", type: "text" },
    { column: "title_at", path: "titleAt", type: "text" },
    { column: "link_at", path: "linkAt", type: "text" },
    { column: "date_at", path: "dateAt", type: "text" },
    { column: "summary_at", path: "summaryAt", type: "text" },
    { column: "last_error", path: "lastError", type: "text" },
    { column: "last_fetched_at", path: "lastFetchedAt", type: "int" },
  ],
  children: [],
};

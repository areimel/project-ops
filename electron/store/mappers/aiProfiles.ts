import type { TableDef } from "../sql/tableDef";

// "int" passes a number through unchanged, so it also serves the REAL column `temperature`.
export const aiProfilesDef: TableDef = {
  table: "ai_profiles", fk: "profile_id",
  cols: [
    { column: "name", path: "name", type: "text" },
    { column: "provider", path: "provider", type: "text" },
    { column: "preset", path: "preset", type: "text" },
    { column: "base_url", path: "baseUrl", type: "text" },
    { column: "model", path: "model", type: "text" },
    { column: "temperature", path: "temperature", type: "int" },
    { column: "max_output_tokens", path: "maxOutputTokens", type: "int" },
  ],
  children: [],
};

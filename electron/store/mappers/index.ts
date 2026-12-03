import type { TableDef } from "../sql/tableDef";
import { notesDef } from "./notes";
import { projectsDef } from "./projects";
import { resourceLinksDef } from "./resourceLinks";
import { rootsDef } from "./roots";
import { tasksDef } from "./tasks";

/** Table definitions keyed by the collection spec's name. */
export const TABLE_DEFS: Record<string, TableDef> = {
  projects: projectsDef,
  "project-roots": rootsDef,
  "resource-links": resourceLinksDef,
  "dashboard-notes": notesDef,
  tasks: tasksDef,
};

/** Order for whole-set writes (import, reset): parents before the collections that point at them. */
export const PARENT_FIRST: readonly string[] = ["project-roots", "projects", "resource-links", "dashboard-notes", "tasks"];

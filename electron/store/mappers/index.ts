import { projectSpec, rootSpec } from "../../../shared/projects";
import { noteSpec } from "../../../shared/notes/notes";
import { resourceLinkSpec } from "../../../shared/resources/links";
import { taskSpec } from "../../../shared/tasks/tasks";
import type { TableDef } from "../sql/tableDef";
import { notesDef } from "./notes";
import { projectsDef } from "./projects";
import { resourceLinksDef } from "./resourceLinks";
import { rootsDef } from "./roots";
import { tasksDef } from "./tasks";

/** Table definitions keyed by the collection spec's name. */
export const TABLE_DEFS: Record<string, TableDef> = {
  [projectSpec.name]: projectsDef,
  [rootSpec.name]: rootsDef,
  [resourceLinkSpec.name]: resourceLinksDef,
  [noteSpec.name]: notesDef,
  [taskSpec.name]: tasksDef,
};

/** Order for whole-set writes (import, reset): parents before the collections that point at them. */
export const PARENT_FIRST: readonly string[] = [rootSpec.name, projectSpec.name, resourceLinkSpec.name, noteSpec.name, taskSpec.name];

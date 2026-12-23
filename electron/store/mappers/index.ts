import { aiProfileSpec } from "../../../shared/ai/profiles";
import { projectSpec, rootSpec } from "../../../shared/projects";
import { resourceLinkSpec } from "../../../shared/resources/links";
import { newsSourceSpec } from "../../../shared/news/sources";
import { serviceSpec } from "../../../shared/usage/services";
import { taskSpec } from "../../../shared/tasks/tasks";
import type { TableDef } from "../sql/tableDef";
import { aiProfilesDef } from "./aiProfiles";
import { newsSourcesDef } from "./newsSources";
import { projectsDef } from "./projects";
import { resourceLinksDef } from "./resourceLinks";
import { rootsDef } from "./roots";
import { servicesDef } from "./services";
import { tasksDef } from "./tasks";

/** Table definitions keyed by the collection spec's name. */
export const TABLE_DEFS: Record<string, TableDef> = {
  [projectSpec.name]: projectsDef,
  [rootSpec.name]: rootsDef,
  [resourceLinkSpec.name]: resourceLinksDef,
  [taskSpec.name]: tasksDef,
  [serviceSpec.name]: servicesDef,
  [newsSourceSpec.name]: newsSourcesDef,
  [aiProfileSpec.name]: aiProfilesDef,
};

/** Order for whole-set writes (import, reset): parents before the collections that point at them. */
export const PARENT_FIRST: readonly string[] = [rootSpec.name, projectSpec.name, resourceLinkSpec.name, taskSpec.name, serviceSpec.name, newsSourceSpec.name, aiProfileSpec.name];

// The ordered schema migrations. A new one is a new file and a new entry here; never edit a shipped one.
import { INITIAL } from "./001_initial";
import { DROP_NOTES } from "./002_drop_notes";
import { SERVICES } from "./003_services";
import { PROJECT_SERIALS } from "./004_project_serials";
import { NEWS } from "./005_news";
import { PLUGINS } from "./006_plugins";
import { AI } from "./007_ai";

export interface Migration { version: number; name: string; sql: string }

export const MIGRATIONS: readonly Migration[] = [INITIAL, DROP_NOTES, SERVICES, PROJECT_SERIALS, NEWS, PLUGINS, AI];

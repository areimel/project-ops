import type { ComponentType, LazyExoticComponent } from "react";
import type { CommandSpec } from "../../shared/commands";
import type { FeatureId } from "../../shared/features";
import type { IconName } from "../components/common/Icon";

/** An app command. `run` is for plugin screens (the shell has no handler of its own for them);
 *  `feature` hides the command while that feature is off. */
export type AppCommand = CommandSpec & { run?: () => void; feature?: FeatureId };

export interface AppDefinition {
  id: string;                     // ^[a-z][a-z0-9-]{0,31}$, also the CSS prefix and command prefix
  name: string;                   // "Projects"
  icon: IconName;
  summary: string;                // one line: what the app is for
  component: LazyExoticComponent<ComponentType> | ComponentType;   // lazy(() => import("./ProjectsApp")), or a plain component for a plugin
  commands?: readonly AppCommand[];                // static; ids start with `${id}.`
  feature?: FeatureId;            // hidden and idle while this feature is off
  plugin?: string;                // the owning plugin id, set for a plugin screen
}

import { describe, expect, it } from "vitest";
import type { PluginAi, PluginContext, PluginProject, PluginTask } from "../../plugin-api/index";
import type { createContextFactory } from "../../renderer/plugins/context";
import type { toPluginProject, toPluginTask } from "../../renderer/plugins/apiModel";
import type { UiKit } from "../../renderer/plugins/uiKit";
import type { ProjectView } from "../../shared/projects/view";
import type { TaskView } from "../../shared/tasks/tasks";

type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends (<T>() => T extends B ? 1 : 2) ? true : false;
const yes = <T extends true>(): T | undefined => undefined;

// The object the factory builds is a PluginContext, and the app's views carry the declared subsets.
type Built = ReturnType<ReturnType<typeof createContextFactory>>;
const _built: Built extends PluginContext ? true : false = true;
const _ui: UiKit extends PluginContext["ui"] ? true : false = true;
const _keys = yes<Equal<keyof UiKit, keyof PluginContext["ui"]>>();
const _project = yes<ProjectView extends PluginProject ? true : false>();
const _task = yes<TaskView extends PluginTask ? true : false>();
const _mapP = yes<Equal<ReturnType<typeof toPluginProject>, PluginProject>>();
const _mapT = yes<Equal<ReturnType<typeof toPluginTask>, PluginTask>>();

const _ai = yes<Equal<Built["ai"], PluginAi>>();

const NAMES = [
  "Button", "IconButton", "Icon", "Badge", "Card", "CardHeader", "CardBody", "CardFooter", "EmptyState", "Field",
  "TextField", "TextArea", "Switch", "Checkbox", "Dropdown", "SectionHead", "Toolbar", "Spinner", "iconNames",
] as const;
const _names = yes<Equal<keyof PluginContext["ui"], (typeof NAMES)[number]>>();

describe("the plugin API typings", () => {
  it("match what the runtime builds (checked by the compiler)", () => {
    void [_built, _ui, _keys, _project, _task, _mapP, _mapT, _names, _ai];
    expect(NAMES).toHaveLength(19);
  });
});

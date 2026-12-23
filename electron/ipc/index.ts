import { register as ai } from "./ai";
import { register as aiChat } from "./aiChat";
import { register as aiNews } from "./aiNews";
import { register as app } from "./app";
import { register as data } from "./data";
import { register as news } from "./news";
import { register as plugins } from "./plugins";
import { register as projects } from "./projects";
import { register as resources } from "./resources";
import { register as settings } from "./settings";
import { register as tasks } from "./tasks";
import { register as update } from "./update";
import { register as usage } from "./usage";

export function registerIpc(): void {
  for (const register of [app, data, settings, projects, resources, tasks, usage, news, update, plugins, ai, aiChat, aiNews]) register();
}

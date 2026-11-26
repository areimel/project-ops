import { register as app } from "./app";
import { register as data } from "./data";
import { register as notes } from "./notes";
import { register as projects } from "./projects";
import { register as resources } from "./resources";
import { register as settings } from "./settings";

export function registerIpc(): void {
  for (const register of [app, data, settings, projects, resources, notes]) register();
}

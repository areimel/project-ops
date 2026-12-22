// From what main holds to the lists the owner context is built from. Pure. This text goes to the model's provider:
// no project name, client, folder, note or token is read here. Categories are left out on purpose: a new project's
// category is its folder's name under the scan folder, which is often a client's.
import type { ProjectView } from "../../../../../shared/projects/view";
import { PROVIDER_LABELS, type ServiceProvider } from "../../../../../shared/usage/services";
import type { OwnerContextInput } from "./ownerContext";

export interface ContextData {
  projects: readonly Pick<ProjectView, "status" | "stack" | "site" | "links">[];
  services: readonly { name: string; provider: ServiceProvider }[];
  sources: readonly { name: string; enabled: boolean }[];
  interests: string;
}

function onGithub(url: string | null | undefined): boolean {
  try { return !!url && new URL(url).hostname === "github.com"; } catch { return false; }
}

/** The stack and hosting of active and paused projects, the tracked services and the sources that are on. */
export function ownerContextInput(data: ContextData): OwnerContextInput {
  const live = data.projects.filter((p) => p.status !== "archived");
  return {
    stack: live.flatMap((p) => p.stack),
    categories: [],
    hosting: live.flatMap((p) => [p.site.hosting, ...p.site.services, onGithub(p.links.repo) ? "GitHub" : ""]).filter((s) => s !== ""),
    services: data.services.flatMap((s) => (s.provider === "custom" ? [s.name] : [s.name, PROVIDER_LABELS[s.provider]])),
    sources: data.sources.filter((s) => s.enabled).map((s) => s.name),
    interests: data.interests,
  };
}

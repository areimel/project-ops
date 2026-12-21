import { lazy } from "react";
import type { AppDefinition } from "../types";
import { RESOURCES_APP_ID } from "./resourcesModel";

export const resources: AppDefinition = {
  id: RESOURCES_APP_ID,
  name: "Resources",
  icon: "server",
  summary: "Usage meters, renewals and links for the services you pay for.",
  feature: "resources",
  component: lazy(() => import("./ResourcesApp")),
  commands: [
    { id: "resources.refresh", label: "Refresh usage", group: "Resources", keys: ["r"], feature: "usage" },
    { id: "resources.add-service", label: "Add service", group: "Resources", feature: "usage" },
    { id: "resources.add-link", label: "Add link", group: "Resources" },
    { id: "resources.refresh-news", label: "Refresh news", group: "Resources", feature: "news" },
    { id: "resources.add-news-source", label: "Add news source", group: "Resources", feature: "news" },
  ],
};

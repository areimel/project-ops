// What the page gets about plugins: views, never paths.
import type { ThemeRef } from "../theme";
import type { PluginKind, PluginState } from "./manifest";

export interface PluginView {
  id: string;
  name: string;
  version: string;
  author: string;
  description: string;
  kind: PluginKind;
  enabled: boolean;
  source: "folder" | "community";
  state: PluginState;
  reason: string;
  lastError: string;
  themes: { ref: ThemeRef; name: string; warnings: number }[];
  hasAuthorUrl: boolean;
  hasMainPart: boolean;
  /** ms; changes on every install and update; 0 with no row. The stamp in the module address. */
  installedAt: number;
}

export interface PluginsState { restricted: boolean; safeMode: boolean }

export interface CommunityPluginView {
  id: string;
  name: string;
  author: string;
  description: string;
  version: string;
  kind: PluginKind;
  state: "ok" | "needs-app";
  reason: string;
  installedVersion: string | null;
  update: boolean;
}

export type ActivationReport = "start" | "ok" | "failed";

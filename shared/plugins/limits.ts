// Plugin ids, limits and file names: the constants every plugin module shares (no imports, so no cycles).

export const PLUGIN_ID = /^[a-z][a-z0-9-]{1,31}$/;
export const THEME_LOCAL_ID = /^[a-z][a-z0-9-]{0,31}$/;

/** Ids a plugin may not take: deep-link and command prefixes, and every app id (built-in and dev). */
export const RESERVED_PLUGIN_IDS: readonly string[] = [
  "shell", "go", "settings", "home", "app", "plugins", "features",
  "dashboard", "projects", "tasks", "resources", "chat", "styleguide", "ai",
];

export const PLUGIN_LIMITS = {
  plugins: 50, themes: 12, manifestBytes: 262144, mainBytes: 2097152, stylesBytes: 524288,
  dataBytes: 1048576, name: 60, description: 300, author: 80, errorText: 500,
} as const;

export const PLUGIN_FILES = { manifest: "manifest.json", renderer: "main.js", styles: "styles.css" } as const;
export const MANIFEST_VERSION = 1;
export const PLUGIN_API_VERSION = 1;

export type PluginKind = "data" | "code";

export const isPluginId = (x: unknown): x is string =>
  typeof x === "string" && PLUGIN_ID.test(x) && !RESERVED_PLUGIN_IDS.includes(x);

/** The byte cap of one plugin file, or null for any other name. */
export function fileCap(name: string): number | null {
  if (name === PLUGIN_FILES.manifest) return PLUGIN_LIMITS.manifestBytes;
  if (name === PLUGIN_FILES.renderer) return PLUGIN_LIMITS.mainBytes;
  if (name === PLUGIN_FILES.styles) return PLUGIN_LIMITS.stylesBytes;
  return null;
}

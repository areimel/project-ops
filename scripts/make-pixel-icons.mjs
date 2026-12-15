// Copies the icons named in scripts/pixel-icons.json (the known-working list) from @iconify-json/pixelarticons
// into renderer/components/common/iconPaths.ts, one filled path per icon on a 24x24 grid.
// Usage: pnpm icons   (after adding "<pixelarticons-name>": "what it is for" to the list)
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { buildPaths, renderModule } from "./lib/pixelIcons.mjs";

const require = createRequire(import.meta.url);
const set = require("@iconify-json/pixelarticons/icons.json");
const list = JSON.parse(readFileSync("scripts/pixel-icons.json", "utf8"));

try {
  const paths = buildPaths(Object.keys(list), set);
  writeFileSync("renderer/components/common/iconPaths.ts", renderModule(paths));
  console.log(`Wrote ${Object.keys(paths).length} icons to renderer/components/common/iconPaths.ts`);
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
}

// Rewrites plugins/registry.json from the folders under plugins/: each entry's `files` (size and SHA-256 of every
// plugin file present) and the facts copied from its manifest. A folder with no entry gets one.
// `--check` writes nothing and exits 1 when the file would change.
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "plugins");
const registryPath = join(root, "registry.json");
// The three file names a plugin may have: PLUGIN_FILES in shared/plugins/limits.ts is the source (a test compares).
const FILE_NAMES = ["manifest.json", "main.js", "styles.css"];
const check = process.argv.includes("--check");

const current = JSON.parse(readFileSync(registryPath, "utf8"));
const folders = readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort();

const plugins = folders.map((id) => {
  const dir = join(root, id);
  const m = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8"));
  const files = [];
  for (const name of FILE_NAMES) {
    let bytes;
    try {
      if (!statSync(join(dir, name)).isFile()) continue;
      bytes = readFileSync(join(dir, name));
    } catch {
      continue;
    }
    files.push({ name, size: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex") });
  }
  return {
    id,
    name: m.name,
    author: m.author ?? "",
    description: m.description ?? "",
    version: m.version,
    minAppVersion: m.minAppVersion,
    kind: m.renderer ? "code" : "data",
    files,
  };
});

const next = `${JSON.stringify({ version: 1, plugins }, null, 2)}\n`;
const before = readFileSync(registryPath, "utf8");
if (check) {
  if (before !== next) {
    console.error("plugins/registry.json is out of date. Run `pnpm plugins:registry`.");
    process.exit(1);
  }
} else if (before !== next) {
  writeFileSync(registryPath, next);
  console.log("Wrote plugins/registry.json");
}

import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { PLUGIN_FILES } from "../../shared/plugins/limits";
import { healManifest, pluginKind } from "../../shared/plugins/manifest";
import { parseRegistry } from "../../shared/plugins/registry";

const root = join(__dirname, "..", "..", "plugins");
const raw = JSON.parse(readFileSync(join(root, "registry.json"), "utf8")) as { plugins: { id: string }[] };
const entries = parseRegistry(raw);

describe("plugins/registry.json", () => {
  it("every entry parses, and nothing is dropped", () => expect(entries).toHaveLength(raw.plugins.length));

  it("lists exactly the theme pack", () => expect(entries.map((e) => e.id)).toEqual(["theme-pack"]));

  it("every listed file exists with that size and sha256", () => {
    for (const e of entries) {
      for (const f of e.files) {
        const bytes = readFileSync(join(root, e.id, f.name));
        expect(bytes.length, `${e.id}/${f.name} size`).toBe(f.size);
        expect(createHash("sha256").update(bytes).digest("hex"), `${e.id}/${f.name} sha256`).toBe(f.sha256);
      }
    }
  });

  it("each manifest heals, its id is its folder, its version and kind equal the list's", () => {
    for (const e of entries) {
      const healed = healManifest(JSON.parse(readFileSync(join(root, e.id, "manifest.json"), "utf8")));
      expect(healed.ok).toBe(true);
      if (!healed.ok) continue;
      expect(healed.manifest.id).toBe(e.id);
      expect(healed.manifest.version).toBe(e.version);
      expect(healed.manifest.minAppVersion).toBe(e.minAppVersion);
      expect(healed.manifest.name).toBe(e.name);
      expect(pluginKind(healed.manifest)).toBe(e.kind);
    }
  });

  it("every folder under plugins/ has an entry", () => {
    const folders = readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
    expect(folders.sort()).toEqual(entries.map((e) => e.id).sort());
  });

  it("the script's file names are the plugin file names", () => {
    const src = readFileSync(join(__dirname, "..", "..", "scripts", "plugin-registry.mjs"), "utf8");
    const m = /const FILE_NAMES = (\[[^\]]*\])/.exec(src);
    expect(m).not.toBeNull();
    expect(JSON.parse(m![1])).toEqual(Object.values(PLUGIN_FILES));
  });
});

import { describe, expect, it } from "vitest";
import { REGISTRY_URL, isPluginUrl, parseRegistry, registryFileUrl } from "../../shared/plugins/registry";

const sha = "a".repeat(64);
const data = (over: Record<string, unknown> = {}) => ({
  id: "theme-pack", name: "Theme pack", author: "A", description: "d", version: "1.0.0", minAppVersion: "0.13.0", kind: "data",
  files: [{ name: "manifest.json", size: 100, sha256: sha }], ...over,
});
const list = (...plugins: unknown[]) => ({ version: 1, plugins });

describe("addresses", () => {
  it("REGISTRY_URL is the main branch of the source repo", () =>
    expect(REGISTRY_URL).toBe("https://raw.githubusercontent.com/areimel/project-ops/main/plugins/registry.json"));
  it("isPluginUrl: that host and that path prefix only", () => {
    expect(isPluginUrl(REGISTRY_URL)).toBe(true);
    expect(isPluginUrl(registryFileUrl("theme-pack", "manifest.json"))).toBe(true);
    for (const u of [
      "http://raw.githubusercontent.com/areimel/project-ops/main/plugins/registry.json",
      "https://user:pw@raw.githubusercontent.com/areimel/project-ops/main/plugins/registry.json",
      "https://raw.githubusercontent.com:444/areimel/project-ops/main/plugins/registry.json",
      "https://raw.githubusercontent.com.evil.com/areimel/project-ops/main/plugins/registry.json",
      "https://raw.githubusercontent.com/other/repo/main/plugins/registry.json",
      "https://raw.githubusercontent.com/areimel/project-ops/main/plugins/../README.md",
      "not a url", "",
    ]) expect(isPluginUrl(u)).toBe(false);
  });
  it("registryFileUrl refuses a bad id or a name outside PLUGIN_FILES", () => {
    expect(() => registryFileUrl("theme-pack", "../x")).toThrow();
    expect(() => registryFileUrl("Bad", "manifest.json")).toThrow();
    expect(() => registryFileUrl("settings", "manifest.json")).toThrow();
    expect(registryFileUrl("theme-pack", "main.js")).toBe("https://raw.githubusercontent.com/areimel/project-ops/main/plugins/theme-pack/main.js");
  });
});

describe("parseRegistry", () => {
  it("keeps a good entry", () => expect(parseRegistry(list(data()))).toHaveLength(1));
  it("drops what is not a version 1 list", () => {
    for (const x of [null, [], "x", { version: 2, plugins: [data()] }, { version: 1 }, { version: 1, plugins: {} }]) expect(parseRegistry(x)).toEqual([]);
  });
  it("drops bad entries and keeps good ones", () => {
    const code = (files: unknown) => data({ id: "code-one", kind: "code", files });
    const m = { name: "manifest.json", size: 5, sha256: sha };
    const bad = [
      data({ files: [{ name: "manifest.json", size: 0, sha256: sha }] }),
      data({ files: [{ name: "manifest.json", size: 262145, sha256: sha }] }),
      data({ files: [{ name: "manifest.json", size: 5, sha256: "xyz" }] }),
      data({ files: [{ name: "host.js", size: 5, sha256: sha }] }),
      data({ files: [{ name: "styles.css", size: 5, sha256: sha }] }),
      data({ files: [m, { name: "main.js", size: 5, sha256: sha }] }),
      code([m]),
      data({ id: "settings" }), data({ id: "X" }), data({ name: "" }), data({ version: "1" }), data({ kind: "other" }), "x", null,
    ];
    const good = code([m, { name: "main.js", size: 5, sha256: sha }]);
    const out = parseRegistry(list(...bad, good, data({ id: "second" })));
    expect(out.map((e) => e.id)).toEqual(["code-one", "second"]);
  });
  it("keeps the first of a duplicate id", () => {
    expect(parseRegistry(list(data(), data({ name: "Other" })))[0].name).toBe("Theme pack");
  });
  it("keeps at most 200 entries", () => {
    const many = Array.from({ length: 250 }, (_, i) => data({ id: `plug-${String.fromCharCode(97 + (i % 26))}${String.fromCharCode(97 + Math.floor(i / 26))}` }));
    expect(parseRegistry(list(...many))).toHaveLength(200);
  });
});

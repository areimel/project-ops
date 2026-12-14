import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ADAPTERS } from "../../electron/features/news/adapters";
import { MAX_REQUESTS } from "../../electron/features/news/adapters/types";
import { toItems } from "../../electron/features/news/newsCore";
import { checkNewsUrl, fixtureName } from "../../electron/features/news/newsGuard";
import { NEWS_PRESETS } from "../../shared/news/presets";

const DIR = join(__dirname, "..", "fixtures", "news");
const NOW = Date.parse("2026-12-14T12:00:00Z");

// Every catalogue entry, through its real adapter and the core, on the saved answer of the live site.
describe("presets on their fixtures", () => {
  for (const preset of NEWS_PRESETS) {
    it(`${preset.id} gives items`, () => {
      const adapter = ADAPTERS[preset.kind];
      const requests = adapter.requests(preset);
      expect(requests.length).toBeGreaterThan(0);
      expect(requests.length).toBeLessThanOrEqual(MAX_REQUESTS);
      for (const r of requests) expect(checkNewsUrl(r.url)).toBeNull();
      const bodies = requests.map((r) => readFileSync(join(DIR, fixtureName(r.url)), "utf8"));
      const items = toItems(adapter.parse(bodies, preset, NOW), { id: "a".repeat(16), itemKind: preset.itemKind }, [], NOW);
      expect(items.length).toBeGreaterThan(0);
      for (const item of items) {
        expect(item.title).not.toBe("");
        expect(item.title).not.toMatch(/<[a-z]/i);
      }
    });
  }

  it("the edited GitHub fixture has one open incident", () => {
    const preset = NEWS_PRESETS.find((p) => p.id === "github-status")!;
    const adapter = ADAPTERS[preset.kind];
    const bodies = adapter.requests(preset).map((r) => readFileSync(join(DIR, fixtureName(r.url)), "utf8"));
    const items = toItems(adapter.parse(bodies, preset, NOW), { id: "a".repeat(16), itemKind: "auto" }, [], NOW);
    expect(items.filter((i) => i.kind === "incident" && i.state === "open")).toHaveLength(1);
  });
});

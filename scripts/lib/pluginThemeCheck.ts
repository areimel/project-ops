// The pure part of `pnpm theme:check <plugin folder>`: result lines and the report for one plugin manifest (no fs).
import { CONTRASTS, MODES, type Contrast, type ResolvedMode } from "../../shared/theme";
import { checkPalette, softBelowHard, type RuleResult } from "../../shared/theme/contrastRules";
import { healManifest } from "../../shared/plugins/manifest";
import type { PluginThemeDef } from "../../shared/plugins/themes";

export interface PluginReport { lines: string[]; checks: number; failed: number }

/** One indented line per rule result, pairs padded to one width. */
export function formatResults(results: RuleResult[]): string[] {
  const w = Math.max(0, ...results.map((r) => `${r.rule.fg} / ${r.rule.bg}`.length));
  return results.map((r) => {
    const pair = `${r.rule.fg} / ${r.rule.bg}`.padEnd(w);
    const tail = r.ok ? "ok" : `FAIL${r.suggest ? `  try ${r.suggest}` : ""}  (${r.rule.why})`;
    return `  ${pair}  ${r.ratio.toFixed(1).padStart(5)}  >= ${r.rule.min.toFixed(1)}  ${tail}`;
  });
}

const asObj = (x: unknown): Record<string, unknown> | null => (typeof x === "object" && x !== null && !Array.isArray(x) ? (x as Record<string, unknown>) : null);

/** Checks every variant of every theme in a raw manifest against the contrast rules. */
export function pluginThemeReport(raw: unknown): PluginReport {
  const healed = healManifest(raw);
  if (!healed.ok) return { lines: [`FAIL manifest: ${healed.reason}`], checks: 1, failed: 1 };
  const m = healed.manifest;
  const lines: string[] = [];
  let checks = 0;
  let failed = 0;
  const rawThemes = Array.isArray(asObj(asObj(raw)?.contributes)?.themes) ? (asObj(asObj(raw)!.contributes)!.themes as unknown[]) : [];
  if (m.themes.length === 0) { lines.push("This plugin contributes no valid theme."); }
  const byId = new Map<string, PluginThemeDef>(m.themes.map((t) => [t.id, t]));
  const seen = new Set<string>();
  for (const rt of rawThemes) {
    const id = asObj(rt)?.id;
    const label = typeof id === "string" ? id : "(no id)";
    const def = typeof id === "string" && !seen.has(id) ? byId.get(id) : undefined;
    if (!def) {
      checks++; failed++;
      lines.push(`\n${m.id}.${label}`, "  FAIL dropped (the theme has no valid id, name or variant, or repeats an id)");
      continue;
    }
    seen.add(def.id);
    lines.push(`\n${m.id}.${def.id} (${def.name})`);
    const rawVariants = asObj(asObj(rt)?.variants);
    for (const mode of MODES as readonly ResolvedMode[]) {
      for (const { id: contrast } of CONTRASTS as readonly { id: Contrast }[]) {
        const p = def.variants[mode]?.[contrast];
        if (!p) {
          const present = asObj(rawVariants?.[mode])?.[contrast] !== undefined;
          if (present) { checks++; failed++; lines.push(`\n  FAIL ${mode} ${contrast}: dropped (a token is missing or not #rrggbb)`); }
          else if (def.variants[mode]) lines.push(`  ${mode} ${contrast}: uses ${contrast === "soft" ? "hard" : "soft"}`);
          continue;
        }
        lines.push(`\n  ${mode} ${contrast}`);
        const results = checkPalette(p);
        for (const r of results) { checks++; if (!r.ok) failed++; }
        lines.push(...formatResults(results));
      }
      const soft = def.variants[mode]?.soft;
      const hard = def.variants[mode]?.hard;
      if (soft && hard) {
        checks++;
        const ok = softBelowHard(soft, hard);
        if (!ok) failed++;
        lines.push(`\n  ${mode}: soft text contrast below hard  ${ok ? "ok" : "FAIL"}`);
      }
    }
  }
  return { lines, checks, failed };
}

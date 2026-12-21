// Bundled by scripts/theme-check.mjs (esbuild) and run in Node: checks the theme files against the contrast rules.
import { existsSync, lstatSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { THEMES, WINDOW_BG, themeVariants } from "../../shared/theme";
import { checkPalette, missingOrExtraTokens, parseThemeBlock, softBelowHard, type Palette } from "../../shared/theme/contrastRules";
import { PLUGIN_FILES, PLUGIN_LIMITS } from "../../shared/plugins/limits";
import { formatResults, pluginThemeReport } from "./pluginThemeCheck";

/** A plugin folder: the argument has a slash, or names a folder (from the current directory) that holds manifest.json. */
function pluginManifestPath(arg: string): string | null {
  const dir = resolve(process.cwd(), arg);
  const file = join(dir, PLUGIN_FILES.manifest);
  if (arg.includes("/") || arg.includes("\\")) return file;
  return existsSync(file) ? file : null;
}

function runPlugin(file: string, arg: string): number {
  let text: string;
  try {
    const st = lstatSync(file);
    if (st.isSymbolicLink() || !st.isFile()) { console.log(`${arg}: ${PLUGIN_FILES.manifest} must be a regular file, not a link or a folder.`); return 1; }
    if (st.size > PLUGIN_LIMITS.manifestBytes) { console.log(`${arg}: ${PLUGIN_FILES.manifest} is over ${PLUGIN_LIMITS.manifestBytes / 1024} KB.`); return 1; }
    text = readFileSync(file, "utf8");
  } catch {
    console.log(`${arg}: no ${PLUGIN_FILES.manifest} found there.`);
    return 1;
  }
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { console.log(`${arg}: ${PLUGIN_FILES.manifest} is not valid JSON.`); return 1; }
  const { lines, checks, failed } = pluginThemeReport(raw);
  for (const l of lines) console.log(l);
  console.log(`\n${arg}: ${checks} checks, ${failed} failed`);
  return failed > 0 ? 1 : 0;
}

/** Prints the report for the ids in `args` (all themes when empty), or for a plugin folder, and returns the exit code. */
export function run(root: string, args: string[]): number {
  if (args.length > 0) {
    const file = pluginManifestPath(args[0]);
    if (file && !THEMES.some((t) => t.id === args[0])) return runPlugin(file, args[0]);
  }
  const ids: string[] = THEMES.map((t) => t.id);
  if (args.length > 0 && !ids.includes(args[0])) {
    console.log(`Unknown theme "${args[0]}". Known themes: ${ids.join(", ")}`);
    return 1;
  }
  const wanted = args.length > 0 ? [args[0]] : ids;
  let anyFailed = false;
  for (const id of wanted) {
    const css = readFileSync(resolve(root, `renderer/theme/themes/${id}.css`), "utf8");
    let checks = 0;
    let failed = 0;
    const palettes: Record<string, Palette> = {};
    for (const v of themeVariants().filter((x) => x.theme === id)) {
      const name = `${id} ${v.label}`;
      console.log(`\n${name}`);
      const p = parseThemeBlock(css, v.theme, v.mode, v.contrast);
      checks++;
      if (!p) { failed++; console.log("  FAIL no block found in the theme file"); continue; }
      palettes[`${v.mode}:${v.contrast}`] = p as Palette;
      const { missing, extra } = missingOrExtraTokens(p);
      checks++;
      if (missing.length || extra.length) { failed++; console.log(`  FAIL tokens: missing [${missing.join(", ")}] extra [${extra.join(", ")}]`); }
      checks++;
      const win = WINDOW_BG[v.theme][v.mode][v.contrast];
      if (win.toLowerCase() !== (p.bg ?? "").toLowerCase()) { failed++; console.log(`  FAIL WINDOW_BG ${win} does not match --bg ${p.bg}`); }
      const results = checkPalette(p as Palette);
      checks += results.length;
      failed += results.filter((r) => !r.ok).length;
      for (const l of formatResults(results)) console.log(l);
    }
    for (const mode of ["light", "dark"]) {
      const soft = palettes[`${mode}:soft`];
      const hard = palettes[`${mode}:hard`];
      if (!soft || !hard) continue;
      checks++;
      const ok = softBelowHard(soft, hard);
      if (!ok) failed++;
      console.log(`\n${id} ${mode}: soft text contrast below hard  ${ok ? "ok" : "FAIL"}`);
    }
    console.log(`\n${id}: ${checks} checks, ${failed} failed`);
    if (failed > 0) anyFailed = true;
  }
  return anyFailed ? 1 : 0;
}

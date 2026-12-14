import { build, context } from "esbuild";

const options = {
  // newsParseWorker is loaded by path at run time (electron/features/news/newsParse.ts), so it is its own bundle.
  entryPoints: { main: "electron/main.ts", preload: "electron/preload.ts", newsParseWorker: "electron/features/news/newsParseWorker.ts" },
  outdir: "dist-electron",
  bundle: true,
  platform: "node",
  format: "cjs",
  target: "node22",
  external: ["electron"],
  sourcemap: true,
};

if (process.argv.includes("--watch")) {
  const ctx = await context(options);
  await ctx.watch();
} else {
  await build(options);
}

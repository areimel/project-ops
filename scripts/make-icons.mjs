// Exports the app icon from its one definition (shared/appIcon.ts: the coolicons QR glyph, three colourways).
// Writes, for every variant:
//   assets/app-icon/<id>.svg                  the SVG master (shown by the Settings picker; edit shared/appIcon.ts, not these)
//   build/app-icons/<id>/<N>x<N>.png, tray.png the PNGs main applies when the owner picks the variant
// and copies the default variant to build/icons/*, build/icon.png and build/tray.png (what electron-builder ships).
// Usage: node scripts/make-icons.mjs   (needs ImageMagick's `convert` on PATH; Node 24 loads the .ts directly)
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { APP_ICONS, DEFAULT_APP_ICON, ICON_SIZES, TRAY_SIZE, appIconSvg } from "../shared/appIcon.ts";

const MASTER = 512;

/** Rasterises the master at 4x the target density, then resizes, so small sizes stay crisp. */
function render(svgFile, size, out) {
  const density = String(Math.ceil(((72 * size) / MASTER) * 4));
  execFileSync("convert", ["-background", "none", "-density", density, svgFile, "-resize", `${size}x${size}`, `PNG32:${out}`]);
}

mkdirSync("assets/app-icon", { recursive: true });
for (const v of APP_ICONS) {
  const svgFile = join("assets/app-icon", `${v.id}.svg`);
  writeFileSync(svgFile, appIconSvg(v, MASTER));
  const dir = join("build/app-icons", v.id);
  mkdirSync(dir, { recursive: true });
  for (const size of ICON_SIZES) render(svgFile, size, join(dir, `${size}x${size}.png`));
  render(svgFile, TRAY_SIZE, join(dir, "tray.png"));
}

const def = join("build/app-icons", DEFAULT_APP_ICON);
mkdirSync("build/icons", { recursive: true });
for (const size of ICON_SIZES) copyFileSync(join(def, `${size}x${size}.png`), `build/icons/${size}x${size}.png`);
copyFileSync(join(def, "512x512.png"), "build/icon.png");
copyFileSync(join(def, "tray.png"), "build/tray.png");
console.log(`wrote assets/app-icon/*.svg, build/app-icons/{${APP_ICONS.map((v) => v.id).join(",")}}/*, build/icons/*, build/icon.png, build/tray.png`);

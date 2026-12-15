// The app icon: one glyph, three colourways. The one source for scripts/make-icons.mjs (which writes the SVG
// masters and PNGs), main (which applies the chosen one) and the Settings picker. The glyph is
// coolicons `qr-code-fill-sharp` (MIT, Kryston Schwarze; THIRD_PARTY_NOTICES.md), copied from iconify.

export const APP_ICON_IDS = ["charcoal", "orange", "light"] as const;
export type AppIconId = (typeof APP_ICON_IDS)[number];

export interface AppIconVariant {
  id: AppIconId;
  label: string;
  bg: string;   // the tile
  fg: string;   // the glyph
}

const CHARCOAL = "#0e0d0b";   // Kojima dark --bg
const ORANGE = "#ff4d00";     // Kojima --accent

export const APP_ICONS: readonly AppIconVariant[] = [
  { id: "charcoal", label: "Charcoal", bg: CHARCOAL, fg: ORANGE },
  { id: "orange", label: "Orange", bg: ORANGE, fg: CHARCOAL },
  { id: "light", label: "Light", bg: "#ffffff", fg: ORANGE },
];

export const DEFAULT_APP_ICON: AppIconId = "charcoal";

/** Every PNG size exported per variant (the .deb's hicolor sizes). */
export const ICON_SIZES = [16, 24, 32, 48, 64, 128, 256, 512] as const;
export const TRAY_SIZE = 32;

export function isAppIconId(v: unknown): v is AppIconId {
  return typeof v === "string" && (APP_ICON_IDS as readonly string[]).includes(v);
}

export function appIconVariant(id: AppIconId): AppIconVariant {
  return APP_ICONS.find((v) => v.id === id) ?? APP_ICONS[0];
}

/** coolicons:qr-code-fill-sharp, 24 x 24 units, verbatim. */
export const GLYPH_PATH =
  "M4 3h6a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1m10 0h6a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1M4 13h6a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1m13 0a1 1 0 0 1 0 2h-3a1 1 0 0 1 0-2Zm3.01 0a1 1 0 0 1 0 2H20a1 1 0 0 1 0-2ZM15 20a1 1 0 0 1-2 0v-2a1 1 0 0 1 2 0Zm6-2v2a1 1 0 0 1-2 0v-1h-1a1 1 0 0 1 0-2h2a1 1 0 0 1 1 1";

/** The glyph's drawn extent inside its 24-unit box (it has 3 units of padding on each side). */
const GLYPH_BOX = { x: 3, y: 3, size: 18 };
const CORNER = 0.09;   // tile corner radius, as a share of the side
const GLYPH = 0.6;     // glyph width, as a share of the side

const round = (n: number): number => Math.round(n * 1000) / 1000;

/** The icon as a standalone SVG: a rounded tile in `bg` with the glyph centred in `fg`. */
export function appIconSvg(v: AppIconVariant, size = 512): string {
  const scale = (size * GLYPH) / GLYPH_BOX.size;
  const offset = (size - GLYPH_BOX.size * scale) / 2;
  const tx = round(offset - GLYPH_BOX.x * scale);
  const ty = round(offset - GLYPH_BOX.y * scale);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
<rect width="${size}" height="${size}" rx="${round(size * CORNER)}" fill="${v.bg}"/>
<path transform="translate(${tx} ${ty}) scale(${round(scale)})" fill="${v.fg}" d="${GLYPH_PATH}"/>
</svg>
`;
}

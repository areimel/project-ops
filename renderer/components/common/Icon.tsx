import { PATHS } from "./iconPaths";

/**
 * The icon set: Pixelarticons (MIT), filled pixel shapes on a 24x24 grid, called by their library names.
 * The paths are generated: add a name to scripts/pixel-icons.json and run `pnpm icons` (docs/guides/icons.md).
 * Crisp at 12, 24 and 48 px; other sizes scale the pixels.
 */
export type IconName = keyof typeof PATHS;

export const ICON_NAMES = Object.keys(PATHS) as IconName[];

export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" shapeRendering="crispEdges" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}

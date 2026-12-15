import { join } from "node:path";
import { DEFAULT_APP_ICON, ICON_SIZES, type AppIconId } from "../../shared/appIcon";
import { brand } from "../../shared/brand";

// Pure part of appIcon.ts: which shipped PNG to use, and where the Linux dock overrides go.
// The .deb installs /usr/share/icons/hicolor/<N>x<N>/apps/<packageName>.png and a desktop entry with
// Icon=<packageName>. GNOME looks in ~/.local/share/icons first, so a file of the same name there wins.

/** Under assetPath(): build/app-icons in dev, resources/app-icons packaged (electron-builder extraResources). */
export const iconFile = (id: AppIconId, size: number): string => `app-icons/${id}/${size}x${size}.png`;
export const trayFile = (id: AppIconId): string => `app-icons/${id}/tray.png`;

/** The size the window icon uses (Windows taskbar, X11 window lists). */
export const WINDOW_ICON_SIZE = 256;

export interface OverrideFile {
  size: number;
  /** Relative to assetPath(). */
  from: string;
  /** Absolute, in the owner's icon theme folder. */
  to: string;
}

/** The hicolor folder in the owner's home that GNOME searches before /usr/share/icons. */
export const userHicolor = (home: string): string => join(home, ".local", "share", "icons", "hicolor");

/** Every per-size override path for this app, whether or not it exists. */
export function overridePaths(home: string): string[] {
  return ICON_SIZES.map((n) => join(userHicolor(home), `${n}x${n}`, "apps", `${brand.packageName}.png`));
}

/**
 * The files to put in place for `id`. The default is what the .deb ships, so it needs none: an empty list means
 * "remove every override" (overridePaths).
 */
export function overrideTargets(home: string, id: AppIconId): OverrideFile[] {
  if (id === DEFAULT_APP_ICON) return [];
  const paths = overridePaths(home);
  return ICON_SIZES.map((size, i) => ({ size, from: iconFile(id, size), to: paths[i] }));
}

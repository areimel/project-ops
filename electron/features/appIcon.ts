import { app, nativeImage, type NativeImage } from "electron";
import { copyFileSync, existsSync, mkdirSync, renameSync, rmSync, utimesSync } from "node:fs";
import { homedir } from "node:os";
import { dirname } from "node:path";
import type { AppIconId } from "../../shared/appIcon";
import { getSettings, onSettingsChanged } from "../store/settings";
import { getWindow } from "../window";
import { assetPath } from "./assets";
import { WINDOW_ICON_SIZE, iconFile, overridePaths, overrideTargets, userHicolor } from "./appIconCore";
import { log } from "./logger";
import { setTrayIcon } from "./tray";

// Applies the owner's app icon (Settings > Appearance): the window icon (Windows, X11), the macOS dock, the tray,
// and on a packaged Linux build the GNOME dock, through same-named files in ~/.local/share/icons (appIconCore.ts).
// Every failure is logged, never thrown: an icon must not stand in the way of a settings save.

/** The window icon for `id`, for createWindow. Empty when the file is missing. */
export function windowIcon(id: AppIconId = getSettings().appIcon): NativeImage {
  return nativeImage.createFromPath(assetPath(iconFile(id, WINDOW_ICON_SIZE)));
}

/** Copies through a temp file and a rename, so the icon theme never sees half a PNG. */
function putFile(from: string, to: string): void {
  mkdirSync(dirname(to), { recursive: true });
  const tmp = `${to}.tmp-${process.pid}`;
  copyFileSync(from, tmp);
  renameSync(tmp, to);
}

/** Linux, packaged only: in dev there is no desktop entry to override, and files would be left behind. */
function applyDockOverrides(id: AppIconId): void {
  if (process.platform !== "linux" || !app.isPackaged) return;
  const home = homedir();
  try {
    const targets = overrideTargets(home, id);
    if (targets.length === 0) for (const p of overridePaths(home)) rmSync(p, { force: true });
    else for (const t of targets) putFile(assetPath(t.from), t.to);
    const dir = userHicolor(home);
    if (existsSync(dir)) { const now = new Date(); utimesSync(dir, now, now); }   // the icon theme rescans a folder whose time moved
  } catch (e) {
    log.warn("app-icon", "Could not update the dock icon", e);
  }
}

export function applyAppIcon(id: AppIconId): void {
  const image = windowIcon(id);
  if (image.isEmpty()) { log.warn("app-icon", `No icon files for ${id}`); return; }
  try {
    if (process.platform === "darwin") app.dock?.setIcon(image);
    else getWindow()?.setIcon(image);
    setTrayIcon(id);
  } catch (e) {
    log.warn("app-icon", "Could not set the app icon", e);
  }
  applyDockOverrides(id);
}

/** Applies the stored choice now and again whenever it changes. */
export function initAppIcon(): void {
  let current = getSettings().appIcon;
  applyAppIcon(current);
  onSettingsChanged((s) => {
    if (s.appIcon === current) return;
    current = s.appIcon;
    applyAppIcon(current);
  });
}

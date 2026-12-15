import { Menu, Tray, app, nativeImage, type NativeImage } from "electron";
import type { AppIconId } from "../../shared/appIcon";
import { brand } from "../../shared/brand";
import { showWindow } from "../window";
import { assetPath } from "./assets";
import { trayFile } from "./appIconCore";
import { log } from "./logger";

// Icon from assetPath(trayFile(<the owner's app icon>)), swapped by setTrayIcon; menu: Show <name>, Quit. Where there is no tray
// (or no icon file) createTray logs and leaves hasTray() false; nothing else depends on it.
let tray: Tray | null = null;

const alive = (): Tray | null => (tray && !tray.isDestroyed() ? tray : null);

function render(): void {
  const t = alive();
  if (!t) return;
  t.setToolTip(brand.name);
  t.setContextMenu(Menu.buildFromTemplate([
    { label: `Show ${brand.name}`, click: () => showWindow() },
    { type: "separator" },
    { label: "Quit", click: () => app.quit() },
  ]));
}

function trayImage(id: AppIconId): NativeImage {
  const icon = nativeImage.createFromPath(assetPath(trayFile(id)));
  return process.platform === "darwin" && !icon.isEmpty() ? icon.resize({ width: 18, height: 18 }) : icon;
}

export function createTray(id: AppIconId): void {
  if (alive()) return;
  try {
    const icon = trayImage(id);
    if (icon.isEmpty()) { log.warn("tray", "No tray icon found; running without a tray"); return; }
    tray = new Tray(icon);
    tray.on("click", () => showWindow());
    render();
  } catch (e) {
    tray = null;
    log.warn("tray", "Could not create a tray icon", e);
  }
}

/** Swaps the tray icon for the owner's app icon; no tray, or no file, changes nothing. */
export function setTrayIcon(id: AppIconId): void {
  const t = alive();
  if (!t) return;
  const icon = trayImage(id);
  if (!icon.isEmpty()) t.setImage(icon);
}

export function hasTray(): boolean {
  return alive() !== null;
}

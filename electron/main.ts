import { app, protocol } from "electron";
import { brand } from "../shared/brand";
import { setupDevCapture } from "./devCapture";
import { deliverDeepLink, markRendererGone, registerDeepLinks } from "./features/deepLink";
import { argvTargets } from "./features/deepLinkParse";
import { log } from "./features/logger";
import { APP_SCHEME_ENTRY, applyDevCsp, registerAppProtocol } from "./features/appProtocol";
import { initProjects, shutdownProjects } from "./features/projects";
import { initScanSchedule } from "./features/scanSchedule";
import { closeDb } from "./store/db";
import { initTasks } from "./features/tasks";
import { initResources } from "./features/resources";
import { initNews, shutdownNews } from "./features/news/newsRun";
import { initUsage, shutdownUsage } from "./features/usageRun";
import { initUpdate, shutdownUpdate } from "./features/update/update";
import { createTray, hasTray } from "./features/tray";
import { initAppIcon } from "./features/appIcon";
import { initPlugins, servableFile } from "./features/plugins/plugins";
import { shutdownAi } from "./features/ai/aiRun";
import { initAi } from "./features/ai/profiles";
import { initNewsAgent, shutdownNewsAgent } from "./features/ai/modules/newsAgent/newsAgent";
import { registerIpc } from "./ipc/index";
import { buildMenu } from "./menu";
import { applySettingsToNative, getSettings } from "./store/settings";
import { createWindow, getWindow, handleBeforeQuit, lockDownContents, lockDownSession, showWindow } from "./window";

/**
 * Stops background work. Runs from the real exit paths only: will-quit (the quit is going ahead; before-quit can
 * still be cancelled by the unsaved-changes guard) and SIGINT/SIGTERM. Safe to call twice.
 */
function shutdown(): void {
  shutdownProjects();
  shutdownUsage();
  shutdownNews();
  shutdownNewsAgent();
  shutdownAi();
  shutdownUpdate();
  closeDb();
}

function openMainWindow(): void {
  createWindow({ canHideToTray: hasTray, onClosed: markRendererGone });
}

/** A command line (first launch or a second instance): a deep link to open. */
function routeArgv(argv: readonly string[]): void {
  const { link } = argvTargets(argv);
  if (link) deliverDeepLink(link);
}

if (process.platform === "win32") app.setAppUserModelId(brand.appId);
protocol.registerSchemesAsPrivileged([APP_SCHEME_ENTRY]); // privileged schemes: once, before ready

process.on("uncaughtException", (e) => log.error("main", "Uncaught exception", e));
process.on("unhandledRejection", (e) => log.error("main", "Unhandled rejection", e));

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", (_e, argv) => {
    showWindow();
    routeArgv(argv);
  });
  app.on("web-contents-created", (_e, contents) => lockDownContents(contents));
  app.on("activate", () => { if (!getWindow()) openMainWindow(); });                // macOS dock click
  app.on("before-quit", (e) => { handleBeforeQuit(e); });
  app.on("will-quit", () => shutdown());
  // The app stays alive without a window on macOS only. With close-to-tray the window is hidden, not closed.
  app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
  for (const sig of ["SIGINT", "SIGTERM"] as const) {
    process.on(sig, () => { shutdown(); app.exit(0); });
  }
  registerDeepLinks(deliverDeepLink);

  void app.whenReady().then(() => {
    log.info("main", `Starting ${brand.name} ${app.getVersion()} (${process.platform}, electron ${process.versions.electron})`);
    lockDownSession();
    const dev = process.env.VITE_DEV_SERVER_URL;
    if (dev) applyDevCsp(dev);
    registerAppProtocol({ devOrigin: dev ? new URL(dev).origin : null, servable: servableFile });
    registerIpc();
    initPlugins();         // scan the plugins folder; the activation guard is swept first
    initProjects();        // pushes only; scans run when a root is added, on demand and on the schedule below
    initScanSchedule();    // automatic rescans (Settings > Projects), the first 20 s after start
    initResources();
    initUsage();
    initNews();
    initAi();              // running model calls stop when AI is switched off
    initNewsAgent();       // scores news after a refresh and writes the daily report, when switched on
    initTasks();
    initUpdate();          // the app's own updates: a daily check in a packaged build (Settings > About)
    openMainWindow();
    applySettingsToNative();
    const win = getWindow();
    if (win) setupDevCapture(win);
    createTray(getSettings().appIcon);
    initAppIcon();         // the window, tray and (packaged Linux) dock icon, and again on every change
    buildMenu();
  });
}

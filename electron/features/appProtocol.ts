import { protocol, session } from "electron";
import { realpathSync } from "node:fs";
import { join, resolve } from "node:path";
import { APP_ORIGIN, PLUGIN_HOST, appScheme, buildCsp } from "../../shared/csp";
import { serveApp } from "./appServe";
import { servePlugin } from "./pluginServe";

export const APP_SCHEME_ENTRY: Electron.CustomScheme = { scheme: appScheme, privileges: { standard: true, secure: true, corsEnabled: true } };

export const appUrl = (path = "index.html"): string => `${APP_ORIGIN}/${path}`;

/**
 * After app ready: answers project-ops-app://renderer/... from dist-renderer (packaged only) and
 * project-ops-app://plugins/<id>/<file> through `servable` (packaged and dev). In dev the page comes from
 * Vite, so any other host gets a 404.
 */
export function registerAppProtocol(o: { devOrigin: string | null; servable: (id: string, file: string) => string | null }): void {
  const pageOrigin = o.devOrigin ?? APP_ORIGIN;
  let root = "";
  let csp = "";
  if (!o.devOrigin) {
    const dir = join(__dirname, "../dist-renderer");
    try { root = realpathSync(dir); } catch { root = resolve(dir); }
    csp = buildCsp();
  }
  protocol.handle(appScheme, (req) => {
    let host = "";
    try { host = new URL(req.url).hostname; } catch { /* answered below */ }
    if (host === PLUGIN_HOST) return servePlugin(req.url, req.method, pageOrigin, o.servable);
    if (o.devOrigin) return new Response(null, { status: 404 });
    return serveApp(root, req.url, req.method, csp);
  });
}

/** Dev only: the Vite dev server sends no CSP, so main adds the dev policy to its documents. */
export function applyDevCsp(devUrl: string): void {
  const origin = new URL(devUrl).origin;
  const csp = buildCsp(origin);
  session.defaultSession.webRequest.onHeadersReceived({ urls: [`${origin}/*`] }, (details, cb) => {
    if (details.resourceType !== "mainFrame") { cb({}); return; }
    cb({ responseHeaders: { ...details.responseHeaders, "Content-Security-Policy": [csp] } });
  });
}

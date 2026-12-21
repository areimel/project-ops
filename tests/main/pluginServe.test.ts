import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { servePlugin } from "../../electron/features/pluginServe";
import { APP_ORIGIN, PLUGIN_ORIGIN } from "../../shared/csp";

let dir: string;
const files = new Map<string, string>();
const servable = (id: string, file: string): string | null => files.get(`${id}/${file}`) ?? null;
const get = (path: string, method = "GET") => servePlugin(`${PLUGIN_ORIGIN}${path}`, method, APP_ORIGIN, servable);

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "pluginserve-"));
  mkdirSync(join(dir, "p-one"));
  writeFileSync(join(dir, "p-one", "main.js"), "export const a = 1;");
  writeFileSync(join(dir, "p-one", "styles.css"), ":root{}");
  writeFileSync(join(dir, "secret.txt"), "secret");
  symlinkSync(join(dir, "secret.txt"), join(dir, "p-one", "link.js"));
  writeFileSync(join(dir, "big.js"), Buffer.alloc(2 * 1024 * 1024 + 1));
  files.set("p-one/main.js", join(dir, "p-one", "main.js"));
  files.set("p-one/styles.css", join(dir, "p-one", "styles.css"));
  files.set("p-link/main.js", join(dir, "p-one", "link.js"));
  files.set("p-big/main.js", join(dir, "big.js"));
});

describe("servePlugin", () => {
  it("answers /<id>/main.js with type, nosniff, no-store and the page origin", async () => {
    const r = await get("/p-one/main.js?v=3");
    expect(r.status).toBe(200);
    expect(await r.text()).toBe("export const a = 1;");
    expect(r.headers.get("Access-Control-Allow-Origin")).toBe(APP_ORIGIN);
    expect(r.headers.get("Cache-Control")).toBe("no-store");
    expect(r.headers.get("Content-Type")).toBe("text/javascript; charset=utf-8");
    expect(r.headers.get("X-Content-Type-Options")).toBe("nosniff");
  });
  it("answers styles.css as css and HEAD without a body", async () => {
    const r = await get("/p-one/styles.css");
    expect(r.headers.get("Content-Type")).toBe("text/css; charset=utf-8");
    const h = await get("/p-one/main.js", "HEAD");
    expect(h.status).toBe(200);
    expect(await h.text()).toBe("");
  });
  it("names the dev origin when the page comes from it", async () => {
    const r = await servePlugin(`${PLUGIN_ORIGIN}/p-one/main.js`, "GET", "http://localhost:5173", servable);
    expect(r.headers.get("Access-Control-Allow-Origin")).toBe("http://localhost:5173");
  });
  it("404 for another host, a deeper path, '..', a third file name, servable null, a symlink and a file over its cap", async () => {
    expect((await servePlugin(`${APP_ORIGIN}/p-one/main.js`, "GET", APP_ORIGIN, servable)).status).toBe(404);
    for (const p of ["/p-one/sub/main.js", "/p-one/../main.js", "/p-one/%2e%2e/main.js", "/p-one/other.js", "/p-one/manifest.json",
      "/p-none/main.js", "/Bad/main.js", "/settings/main.js", "/p-one", "/", "/p-link/main.js", "/p-big/main.js"]) {
      expect((await get(p)).status, p).toBe(404);
    }
  });
  it("405 for POST and 400 for a bad url", async () => {
    expect((await get("/p-one/main.js", "POST")).status).toBe(405);
    expect((await servePlugin("not a url", "GET", APP_ORIGIN, servable)).status).toBe(400);
  });
});

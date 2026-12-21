import { describe, expect, it } from "vitest";
import { brand } from "../../shared/brand";
import { APP_ORIGIN, PLUGIN_ORIGIN, appScheme, buildCsp, pluginFileUrl } from "../../shared/csp";

const directives = (csp: string): Record<string, string> =>
  Object.fromEntries(csp.split("; ").map((d) => { const [k, ...rest] = d.split(" "); return [k, rest.join(" ")]; }));

describe("buildCsp", () => {
  it("packaged: closed network, own origin only, no data: fonts", () => {
    const d = directives(buildCsp());
    expect(d["default-src"]).toBe("'self'");
    expect(d["script-src"]).toBe(`'self' ${PLUGIN_ORIGIN}`);
    expect(d["style-src"]).toBe(`'self' 'unsafe-inline' ${PLUGIN_ORIGIN}`);
    expect(d["connect-src"]).toBe("'none'");
    expect(d["font-src"]).toBe("'self'");
    expect(d["img-src"]).toBe("'self' data:");
    expect(d["media-src"]).toBe("'none'");
    expect(d["base-uri"]).toBe("'none'");
    expect(d["object-src"]).toBe("'none'");
    expect(d["frame-ancestors"]).toBe("'none'");
    expect(buildCsp()).not.toMatch(/https?:|\*/);
  });
  it("dev: only the dev server's WebSocket and the refresh preamble are added", () => {
    const d = directives(buildCsp("http://localhost:5173"));
    expect(d["connect-src"]).toBe("'self' ws://localhost:5173");
    expect(d["script-src"]).toBe(`'self' 'unsafe-inline' ${PLUGIN_ORIGIN}`);
    expect(d["style-src"]).toBe(`'self' 'unsafe-inline' ${PLUGIN_ORIGIN}`);
    expect(d["img-src"]).toBe("'self' data:");
    expect(d["frame-ancestors"]).toBe("'none'");
  });
  it("the app origin is its own scheme, not file:", () => {
    expect(appScheme).toBe(`${brand.scheme}-app`);
    expect(APP_ORIGIN).toBe(`${appScheme}://renderer`);
  });
  it("the plugin host is a second host of the app scheme", () => {
    expect(PLUGIN_ORIGIN).toBe(`${appScheme}://plugins`);
    expect(pluginFileUrl("p-one", "main.js", 7)).toBe(`${PLUGIN_ORIGIN}/p-one/main.js?v=7`);
  });
});

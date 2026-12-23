// The fetch handed to every provider, so model calls go through Electron's net.fetch under one rule: the profile's
// own origin (or the hosted provider's one host), http(s) as shared/ai/address.ts allows it, no cookies,
// credentials or referrer, and no redirects. The response body is capped as it passes (not buffered), so streaming works.
// Log lines carry the host only, never the path, a header or a body.
import { net } from "electron";
import { aiHost } from "../../../shared/ai/address";
import type { AiProvider } from "../../../shared/ai/profiles";
import { log } from "../logger";
import { AI_ERROR_TEXT, AiError, capResponse, requestAllowed } from "./aiCore";

export function aiFetch(baseUrl: string, provider: AiProvider = "openai-compatible"): typeof fetch {
  return async (input, init) => {
    if (typeof input !== "string" && !(input instanceof URL)) throw new AiError(AI_ERROR_TEXT.refused);
    // What is requested is the address as URL parsed it, so the checked host is the fetched host.
    let url: string;
    try { url = new URL(input).href; } catch { throw new AiError(AI_ERROR_TEXT.refused); }
    const problem = requestAllowed({ provider, baseUrl }, url);
    if (problem) {
      log.warn("ai", `refused a request to ${aiHost(url)}`);
      throw new AiError(problem);
    }
    log.info("ai", `request to ${aiHost(url)}`);
    return capResponse(await net.fetch(url, {
      ...init, redirect: "error", credentials: "omit", cache: "no-store", referrerPolicy: "no-referrer",
    }));
  };
}

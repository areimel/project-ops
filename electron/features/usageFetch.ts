// One HTTPS request to a usage API through Electron's network stack. The URL is checked against USAGE_HOSTS before
// every request, redirects are errors, and the body is read with a hard cap. The token is added here and is never
// logged or returned.
import { net } from "electron";
import { PROVIDER_LABELS, type ServiceProvider } from "../../shared/usage/services";
import { MAX_BODY_BYTES, httpErrorText, isAllowedUrl, type UsageRequest } from "./usageCore";

/** Thrown for a failure whose text is already fit for the owner. */
export class UsageError extends Error {}

async function readCapped(res: Response, signal: AbortSignal): Promise<string> {
  const reader = res.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    if (signal.aborted) throw new DOMException("aborted", "AbortError");
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BODY_BYTES) {
      void reader.cancel().catch(() => undefined);
      throw new UsageError("The answer was larger than expected.");
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString("utf8");
}

export async function fetchJson(provider: ServiceProvider, req: UsageRequest, token: string, signal: AbortSignal): Promise<unknown> {
  if (!isAllowedUrl(req.url)) throw new UsageError("That address is not allowed.");
  let res: Response;
  try {
    res = await net.fetch(req.url, {
      method: req.method, body: req.body, signal, redirect: "error",
      headers: { ...req.headers, Authorization: `Bearer ${token}` },
    });
  } catch (e) {
    if (signal.aborted) throw e;
    throw new UsageError(`Could not reach ${PROVIDER_LABELS[provider]}.`);
  }
  if (!res.ok) {
    void res.body?.cancel().catch(() => undefined);
    throw new UsageError(httpErrorText(PROVIDER_LABELS[provider], res.status));
  }
  const body = await readCapped(res, signal);
  try { return JSON.parse(body); } catch { throw new UsageError(`${PROVIDER_LABELS[provider]} sent an answer this app does not understand.`); }
}

// One GET for a news source: the only request main makes to an owner-supplied address. Every request passes the
// guard (newsGuard.ts) on the address as written and on every address its name resolves to, carries no cookies or
// credentials, refuses redirects, times out after 15 s and reads at most 2 MB. The text is returned unparsed.
//
// Not closed:
// - DNS rebinding. The name is resolved here with dns.lookup, then Chromium resolves it again for the request; a
//   name that answers public then private between the two can still reach the local network. Electron has no
//   per-request way to pin net.fetch to the checked address without breaking TLS name checks.
// - A system proxy. Chromium sends the request through the session's proxy, which resolves the name itself; what the
//   proxy can reach is the proxy's business.
// - Redirects are refused, not followed: Electron 45's net.fetch rejects a redirect under "manual" ("Redirect was
//   cancelled") and never shows the Location, so a hand-checked hop is not possible through it.
// Log lines carry the host only, never the path or query.
import { lookup } from "node:dns/promises";
import { open, realpath } from "node:fs/promises";
import { constants as fsConstants } from "node:fs";
import { isAbsolute, join, relative } from "node:path";
import { app, net } from "electron";
import { brand } from "../../../shared/brand";
import { readCapped } from "../httpBody";
import type { NewsRequest } from "./adapters/types";
import {
  NEWS_FETCH_TIMEOUT_MS, NEWS_MAX_BODY_BYTES, PRIVATE_TEXT, checkNewsUrl, fetchFailureText, fixtureName,
  isPublicAddress, newsHeaders, newsHost, newsHttpErrorText,
} from "./newsGuard";

/** Thrown for a failure whose text is already fit for the owner. */
export class NewsFetchError extends Error {}

const TOO_LARGE = "The answer was larger than expected.";

function fixtureDir(): string | null {
  if (app.isPackaged) return null;
  const dir = process.env[`${brand.envPrefix}_NEWS_FIXTURES`];
  return dir && isAbsolute(dir) ? dir : null;
}

/** Dev stand-in: `<dir>/<fixtureName(url)>`, a regular file inside the folder, read with the same cap. */
async function readFixture(dir: string, url: string, host: string): Promise<string> {
  const name = fixtureName(url);
  if (!name || name.includes("/") || name.includes("\\") || name === "." || name === "..") {
    throw new NewsFetchError(`No fixture for ${host}.`);
  }
  let file: string;
  try {
    const root = await realpath(dir);
    file = await realpath(join(root, name));
    const rel = relative(root, file);
    if (!rel || rel.startsWith("..") || isAbsolute(rel)) throw new Error("outside");
  } catch {
    throw new NewsFetchError(`No fixture for ${host}.`);
  }
  const fh = await open(file, fsConstants.O_RDONLY | fsConstants.O_NOFOLLOW | fsConstants.O_NONBLOCK)
    .catch(() => { throw new NewsFetchError(`No fixture for ${host}.`); });
  try {
    const st = await fh.stat();
    if (!st.isFile()) throw new NewsFetchError(`No fixture for ${host}.`);
    if (st.size > NEWS_MAX_BODY_BYTES) throw new NewsFetchError(TOO_LARGE);
    const buf = Buffer.alloc(st.size);
    const { bytesRead } = await fh.read(buf, 0, st.size, 0);
    return buf.subarray(0, bytesRead).toString("utf8");
  } finally {
    await fh.close();
  }
}

/** Every address the name resolves to must be public; at least one must exist. */
async function checkResolved(host: string): Promise<void> {
  let addrs: { address: string }[];
  try {
    addrs = await lookup(host, { all: true, verbatim: true });
  } catch {
    throw new NewsFetchError(`Could not find ${host}.`);
  }
  if (addrs.length === 0 || !addrs.every((a) => isPublicAddress(a.address))) throw new NewsFetchError(PRIVATE_TEXT);
}

export async function fetchNewsText(req: NewsRequest, signal: AbortSignal): Promise<string> {
  const problem = checkNewsUrl(req.url);
  if (problem) throw new NewsFetchError(problem);
  // What is requested is the address as the guard parsed it, never the text as written, so the host that was checked
  // and the host that is fetched cannot differ by a parser's reading.
  const url = new URL(req.url).href;
  const host = newsHost(url);

  const dir = fixtureDir();
  if (dir) return readFixture(dir, url, host);   // never the network in this mode

  await checkResolved(host);
  if (signal.aborted) throw new DOMException("aborted", "AbortError");

  const timeout = AbortSignal.timeout(NEWS_FETCH_TIMEOUT_MS);
  const both = AbortSignal.any([signal, timeout]);
  let res: Response;
  try {
    res = await net.fetch(url, {
      method: "GET", headers: newsHeaders(req.headers), signal: both,
      redirect: "error", credentials: "omit", cache: "no-store", referrerPolicy: "no-referrer",
    });
  } catch (e) {
    if (signal.aborted) throw e;
    if (timeout.aborted) throw new NewsFetchError(`${host} took too long to answer.`);
    throw new NewsFetchError(fetchFailureText(e instanceof Error ? e.message : String(e), host));
  }
  if (!res.ok) {
    void res.body?.cancel().catch(() => undefined);
    throw new NewsFetchError(newsHttpErrorText(res.status));
  }
  try {
    return await readCapped(res, both, NEWS_MAX_BODY_BYTES, () => new NewsFetchError(TOO_LARGE));
  } catch (e) {
    if (signal.aborted || e instanceof NewsFetchError) throw e;
    if (timeout.aborted) throw new NewsFetchError(`${host} took too long to answer.`);
    throw new NewsFetchError(`Could not reach ${host}.`);
  }
}

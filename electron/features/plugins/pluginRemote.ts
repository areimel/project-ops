// One GET for a community plugin file or the list. The only host is raw.githubusercontent.com, checked with
// isPluginUrl before every request. No cookies, credentials or referrer, redirects are an error, 15 s timeout, byte
// cap on every read. With APP_PLUGIN_FIXTURES (unpackaged only) the bytes come from a folder instead of the network.
// Log lines carry the host only, never the path.
import { realpath } from "node:fs/promises";
import { isAbsolute, join, relative } from "node:path";
import { app, net } from "electron";
import { brand } from "../../../shared/brand";
import { PLUGIN_HOSTS, isPluginUrl } from "../../../shared/plugins/registry";
import { readCappedBytes } from "../httpBody";
import { log } from "../logger";
import { readSmallBytes } from "../smallFile";

const TIMEOUT_MS = 15000;
const UNREACHABLE = "Could not reach GitHub. Check your connection and try again.";
const TOO_SLOW = "GitHub took too long to answer. Try again later.";
const TOO_LARGE = "A downloaded file was larger than the community list says, so nothing was installed.";
const NO_FIXTURE = "The community list is not available here.";

function fixtureDir(): string | null {
  if (app.isPackaged) return null;
  const dir = process.env[`${brand.envPrefix}_PLUGIN_FIXTURES`];
  return dir && isAbsolute(dir) ? dir : null;
}

/** The part of the address after `/<owner>/<repo>/main/plugins/`, or null for a path that does not fit. */
function fixtureRest(url: string): string | null {
  const parts = new URL(url).pathname.split("/").filter((p) => p !== "");
  if (parts.length < 5 || parts[2] !== "main" || parts[3] !== "plugins") return null;
  const rest = parts.slice(4);
  return rest.every((p) => p !== "." && p !== ".." && !p.includes("\\")) ? rest.join("/") : null;
}

async function readFixture(dir: string, url: string, maxBytes: number): Promise<Buffer> {
  const rest = fixtureRest(url);
  if (!rest) throw new Error(NO_FIXTURE);
  let file: string;
  try {
    const root = await realpath(dir);
    file = await realpath(join(root, rest));
    const rel = relative(root, file);
    if (!rel || rel.startsWith("..") || isAbsolute(rel)) throw new Error("outside");
  } catch {
    throw new Error(NO_FIXTURE);
  }
  const bytes = await readSmallBytes(file, maxBytes);
  if (!bytes) throw new Error(TOO_LARGE);
  return bytes;
}

/** The bytes at `url` (a plugin address), at most `maxBytes`. Throws an Error whose text is fit for the owner. */
export async function fetchPluginBytes(url: string, maxBytes: number): Promise<Buffer> {
  if (!isPluginUrl(url)) throw new Error("That address is not one Project Ops downloads plugins from.");
  const dir = fixtureDir();
  if (dir) return readFixture(dir, url, maxBytes);   // never the network in this mode

  // The address as the URL parser read it is what is requested, so the host that was checked is the host fetched.
  const href = new URL(url).href;
  const host = PLUGIN_HOSTS[0];
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  let res: Response;
  try {
    res = await net.fetch(href, {
      method: "GET", signal: timeout,
      redirect: "error", credentials: "omit", cache: "no-store", referrerPolicy: "no-referrer",
    });
  } catch (e) {
    log.warn("plugins", `Request to ${host} failed.`, e instanceof Error ? e.name : "error");
    throw new Error(timeout.aborted ? TOO_SLOW : UNREACHABLE);
  }
  if (!res.ok) {
    void res.body?.cancel().catch(() => undefined);
    log.warn("plugins", `${host} answered ${res.status}`);
    throw new Error(`GitHub answered with an error (${res.status}). Try again later.`);
  }
  try {
    return await readCappedBytes(res, timeout, maxBytes, () => new Error(TOO_LARGE));
  } catch (e) {
    if (e instanceof Error && e.message === TOO_LARGE) throw e;
    throw new Error(timeout.aborted ? TOO_SLOW : UNREACHABLE);
  }
}

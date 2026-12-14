// The guard between an owner-typed (or imported) address and the machine's own network. Pure: no electron, no
// DNS, no I/O. checkNewsUrl judges the address as written; isPublicAddress judges each address its name resolves
// to (newsFetch.ts runs both on every request). Anything not clearly public is refused.

export const NEWS_MAX_BODY_BYTES = 2_000_000;
export const NEWS_FETCH_TIMEOUT_MS = 15_000;
export const NEWS_MAX_REDIRECTS = 3;
export const NEWS_MAX_URL = 2048;

export const PRIVATE_TEXT = "That address points at this computer or a private network.";
export const REDIRECT_TEXT = "This address redirects; use the final address.";

/**
 * Name endings that never reach a public site: local, reserved or documentation names. `.example` is refused too
 * (RFC 2606 reserves it); `example.com` is an ordinary name and passes.
 */
const LOCAL_SUFFIXES = [
  "localhost", "local", "localdomain", "internal", "lan", "home", "arpa", "corp", "intranet", "private",
  "test", "invalid", "example", "onion",
];

/** Null when the address may be requested, else an owner-readable sentence. */
export function checkNewsUrl(url: string): string | null {
  if (typeof url !== "string" || url.length === 0) return "Enter a web address.";
  if (url.length > NEWS_MAX_URL) return "That address is too long.";
  let u: URL;
  try { u = new URL(url); } catch { return "That is not a web address."; }
  if (u.href.length > NEWS_MAX_URL) return "That address is too long.";
  if (u.protocol !== "https:") return "Only https addresses can be used.";
  if (u.username || u.password) return "The address must not contain a user name or password.";
  if (u.port !== "") return "The address must not name a port.";
  return checkHostname(u.hostname);
}

function checkHostname(raw: string): string | null {
  const host = raw.toLowerCase().replace(/\.+$/, "");
  if (!host) return "That is not a web address.";
  // WHATWG URL turns every numeric host form (decimal, hex, octal, short) into a dotted quad, and keeps v6 in brackets.
  if (host.startsWith("[") || host.includes(":") || /^[0-9.]+$/.test(host)) return "Use the site's name, not a numeric address.";
  if (!host.includes(".")) return PRIVATE_TEXT;
  const last = host.slice(host.lastIndexOf(".") + 1);
  if (LOCAL_SUFFIXES.includes(last)) return PRIVATE_TEXT;
  return null;
}

/** The host of an address for log lines and messages (never the path or query). "" when it does not parse. */
export function newsHost(url: string): string {
  try { return new URL(url).hostname; } catch { return ""; }
}

// ---- resolved addresses ----

function parseV4(ip: string): number[] | null {
  const parts = ip.split(".");
  if (parts.length !== 4) return null;
  const out: number[] = [];
  for (const p of parts) {
    if (!/^(0|[1-9][0-9]{0,2})$/.test(p)) return null;
    const n = Number(p);
    if (n > 255) return null;
    out.push(n);
  }
  return out;
}

/** Eight 16-bit groups, or null. Accepts "::" and a trailing dotted quad; refuses zone ids. */
function parseV6(ip: string): number[] | null {
  if (!/^[0-9a-fA-F:.]+$/.test(ip)) return null;
  let tail: number[] = [];
  let text = ip;
  const lastColon = text.lastIndexOf(":");
  if (text.includes(".")) {
    const v4 = parseV4(text.slice(lastColon + 1));
    if (!v4) return null;
    tail = [(v4[0] << 8) | v4[1], (v4[2] << 8) | v4[3]];
    text = text.slice(0, lastColon + 1);
    if (!text.endsWith("::")) text = text.slice(0, -1);   // "1:2:3:4:5:6:" -> "1:2:3:4:5:6"; "::" stays
  }
  const halves = text.split("::");
  if (halves.length > 2) return null;
  const groups = (s: string): number[] | null => {
    if (s === "") return [];
    const out: number[] = [];
    for (const g of s.split(":")) {
      if (!/^[0-9a-fA-F]{1,4}$/.test(g)) return null;
      out.push(parseInt(g, 16));
    }
    return out;
  };
  const head = groups(halves[0]);
  if (!head) return null;
  if (halves.length === 1) {
    const all = [...head, ...tail];
    return all.length === 8 ? all : null;
  }
  const rest = groups(halves[1]);
  if (!rest) return null;
  const used = head.length + rest.length + tail.length;
  if (used > 7) return null;
  return [...head, ...new Array<number>(8 - used).fill(0), ...rest, ...tail];
}

type Range = [a: number, b: number, c: number, d: number, bits: number];

const V4_REFUSED: Range[] = [
  [0, 0, 0, 0, 8], [10, 0, 0, 0, 8], [100, 64, 0, 0, 10], [127, 0, 0, 0, 8], [169, 254, 0, 0, 16],
  [172, 16, 0, 0, 12], [192, 0, 0, 0, 24], [192, 0, 2, 0, 24], [192, 88, 99, 0, 24], [192, 168, 0, 0, 16],
  [198, 18, 0, 0, 15], [198, 51, 100, 0, 24], [203, 0, 113, 0, 24], [224, 0, 0, 0, 4], [240, 0, 0, 0, 4],
];

function v4Public(o: number[]): boolean {
  const n = ((o[0] << 24) >>> 0) + (o[1] << 16) + (o[2] << 8) + o[3];
  for (const [a, b, c, d, bits] of V4_REFUSED) {
    const base = ((a << 24) >>> 0) + (b << 16) + (c << 8) + d;
    const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;
    if (((n & mask) >>> 0) === base) return false;
  }
  return true;   // 255.255.255.255 sits in 240/4
}

function embeddedV4(g: number[]): number[] {
  return [g[6] >> 8, g[6] & 0xff, g[7] >> 8, g[7] & 0xff];
}

function v6Public(g: number[]): boolean {
  const zero = (from: number, to: number) => g.slice(from, to).every((x) => x === 0);
  if (zero(0, 5) && g[5] === 0xffff) return v4Public(embeddedV4(g));                  // ::ffff:a.b.c.d
  if (g[0] === 0x64 && g[1] === 0xff9b && zero(2, 6)) return v4Public(embeddedV4(g));  // 64:ff9b::/96 (NAT64)
  if ((g[0] & 0xe000) !== 0x2000) return false;          // only 2000::/3 is global unicast (drops ::, ::1, fc00, fe80, ff00)
  if (g[0] === 0x2001 && g[1] === 0x0db8) return false;  // 2001:db8::/32 documentation
  if (g[0] === 0x2001 && g[1] < 0x0200) return false;    // 2001::/23 protocol assignments, Teredo included
  if (g[0] === 0x2002) return v4Public([g[1] >> 8, g[1] & 0xff, g[2] >> 8, g[2] & 0xff]);   // 6to4
  if (g[0] === 0x3fff && g[1] < 0x1000) return false;    // 3fff::/20 documentation
  return true;
}

/** True only for an address clearly on the public internet; false for anything private, reserved or unparsable. */
export function isPublicAddress(ip: string): boolean {
  if (typeof ip !== "string") return false;
  const v4 = parseV4(ip);
  if (v4) return v4Public(v4);
  const v6 = ip.includes(":") ? parseV6(ip) : null;
  return v6 ? v6Public(v6) : false;
}

// ---- answers ----

export function newsHttpErrorText(status: number): string {
  if (status === 401 || status === 403) return "The site refused the request.";
  if (status === 404) return "Nothing was found at that address.";
  if (status === 429) return "The site is limiting requests; try again later.";
  if (status >= 500 && status <= 599) return "The site is not answering right now.";
  return `Request failed (HTTP ${status}).`;
}

/** Owner text for a rejected net.fetch: Electron rejects a redirect under `redirect: "error"` with a plain Error. */
export function fetchFailureText(message: string, host: string): string {
  if (/redirect/i.test(message)) return REDIRECT_TEXT;
  return `Could not reach ${host}.`;
}

const DROPPED_HEADERS = new Set(["authorization", "proxy-authorization", "cookie", "host"]);

/** The adapter's headers without anything that carries credentials or picks the host. */
export function newsHeaders(headers: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(headers)) {
    if (typeof v === "string" && !DROPPED_HEADERS.has(k.toLowerCase())) out[k] = v;
  }
  return out;
}

/**
 * The dev fixture file for an address: hostname and path, every "/" as "_", trailing "_" dropped, query and hash
 * ignored. "" when the address does not parse. URL parsing has already removed "." and ".." path segments.
 */
export function fixtureName(url: string): string {
  let u: URL;
  try { u = new URL(url); } catch { return ""; }
  return (u.hostname + u.pathname).replace(/\//g, "_").replace(/_+$/, "");
}

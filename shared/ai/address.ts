// The rule for an AI profile's base address. Unlike a news address it may be private: a local model server on this
// computer, the home network or a tailnet is the main use. Plain http is allowed only for such a host, so an API
// key never crosses the public internet in clear. Pure; main runs it on store and again before every request.

export const AI_MAX_URL = 2048;

export const AI_ADDRESS_MESSAGES = {
  empty: "Enter the server's address, such as http://homelab:8000/v1.",
  invalid: "That is not a web address.",
  long: "That address is too long.",
  scheme: "The address must start with http:// or https://.",
  credentials: "The address must not contain a user name or password.",
  clear: "Use https for a server on the internet. Plain http is only for this computer or a private network.",
} as const;

const LOCAL_SUFFIXES = ["localhost", "local", "localdomain", "lan", "home", "internal", "intranet", "private", "corp"];

function v4(host: string): number[] | null {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!m) return null;
  const parts = m.slice(1).map(Number);
  return parts.every((n) => n <= 255) ? parts : null;
}

/** True for a host that is this computer, a private network or a tailnet: a single-label name, a local suffix,
 *  a `*.ts.net` name, or a private, loopback, link-local or CGNAT (100.64/10, Tailscale) address. */
export function isLocalAiHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.+$/, "");
  if (host === "") return false;
  if (host.startsWith("[")) {
    const ip = host.slice(1, -1);
    return ip === "::1" || /^f[cd][0-9a-f]{2}:/.test(ip) || /^fe[89ab][0-9a-f]:/.test(ip);
  }
  const ip = v4(host);
  if (ip) {
    const [a, b] = ip;
    return a === 10 || a === 127 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)
      || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254);
  }
  if (/^[0-9.]+$/.test(host)) return false;
  if (!host.includes(".")) return true;
  if (host.endsWith(".ts.net")) return true;
  return LOCAL_SUFFIXES.includes(host.slice(host.lastIndexOf(".") + 1));
}

/** Null when the address may be used, else an owner-readable sentence. */
export function aiAddressProblem(url: unknown): string | null {
  if (typeof url !== "string" || url.trim() === "") return AI_ADDRESS_MESSAGES.empty;
  if (url.length > AI_MAX_URL) return AI_ADDRESS_MESSAGES.long;
  let u: URL;
  try { u = new URL(url.trim()); } catch { return AI_ADDRESS_MESSAGES.invalid; }
  if (u.protocol !== "http:" && u.protocol !== "https:") return AI_ADDRESS_MESSAGES.scheme;
  if (u.hostname === "") return AI_ADDRESS_MESSAGES.invalid;
  if (u.username !== "" || u.password !== "") return AI_ADDRESS_MESSAGES.credentials;
  if (u.protocol === "http:" && !isLocalAiHost(u.hostname)) return AI_ADDRESS_MESSAGES.clear;
  return null;
}

/** The address as stored: parsed, without query, fragment or a trailing slash; null when it may not be used. */
export function healAiAddress(x: unknown): string | null {
  if (aiAddressProblem(x) !== null) return null;
  const u = new URL((x as string).trim());
  u.search = "";
  u.hash = "";
  const href = u.href.replace(/\/+$/, "");
  return href.length > AI_MAX_URL ? null : href;
}

/** The host for log lines and messages (never the path). "" when it does not parse. */
export function aiHost(url: string): string {
  try { return new URL(url).host; } catch { return ""; }
}

/** Scheme, host and port of a stored base address; "" for "" (the provider's own address) or one that does not parse. */
export function aiOrigin(url: string): string {
  if (url === "") return "";
  try { return new URL(url).origin; } catch { return ""; }
}

/** True when a profile's key must be dropped because its address now points somewhere else. */
export const aiOriginChanged = (before: string, after: string): boolean => aiOrigin(before) !== aiOrigin(after);

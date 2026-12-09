// Pick the dev server's port: the wanted one, or the next free one above it.
// No top-level side effects: importing this opens nothing.
import { createServer } from "node:net";

// Vite binds "localhost", which may be 127.0.0.1 or ::1, and another server may hold either or the wildcard.
const HOSTS = ["127.0.0.1", "::1", "::"];
// A host this machine does not have (no IPv6) says nothing about the port.
const NO_HOST = new Set(["EADDRNOTAVAIL", "EAFNOSUPPORT"]);

function canListen(port, host) {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", (e) => (NO_HOST.has(e.code) ? resolve(true) : e.code === "EADDRINUSE" || e.code === "EACCES" ? resolve(false) : reject(e)));
    server.listen({ port, host, exclusive: true }, () => server.close(() => resolve(true)));
  });
}

/** True when nothing listens on `port` on any loopback or wildcard address. */
export async function isPortFree(port) {
  for (const host of HOSTS) if (!(await canListen(port, host))) return false;
  return true;
}

/** The first port from `start` (inclusive, `tries` ports in all) that `probe` accepts; throws when none is free. */
export async function findFreePort(start, tries = 20, probe = isPortFree) {
  for (let port = start; port < start + tries && port <= 65535; port++) {
    if (await probe(port)) return port;
  }
  throw new Error(`No free port from ${start} to ${Math.min(start + tries - 1, 65535)}; set APP_DEV_PORT to a free one.`);
}

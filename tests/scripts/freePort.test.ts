import { createServer, type Server } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { findFreePort, isPortFree } from "../../scripts/lib/freePort.mjs";

describe("findFreePort", () => {
  it("returns the wanted port when it is free", async () => {
    expect(await findFreePort(5173, 20, async () => true)).toBe(5173);
  });

  it("skips taken ports", async () => {
    const taken = new Set([5173, 5174]);
    expect(await findFreePort(5173, 20, async (p) => !taken.has(p))).toBe(5175);
  });

  it("throws, naming the range, when every port is taken", async () => {
    await expect(findFreePort(5173, 3, async () => false)).rejects.toThrow("5173 to 5175");
  });

  it("never goes past 65535", async () => {
    const seen: number[] = [];
    await expect(findFreePort(65534, 20, async (p) => (seen.push(p), false))).rejects.toThrow("65534 to 65535");
    expect(seen).toEqual([65534, 65535]);
  });
});

describe("isPortFree", () => {
  let server: Server | null = null;
  afterEach(() => new Promise<void>((r) => (server ? server.close(() => r()) : r())));

  it("sees a port held on 127.0.0.1", async () => {
    server = createServer();
    const port = await new Promise<number>((r) =>
      server!.listen(0, "127.0.0.1", () => r((server!.address() as { port: number }).port)));
    expect(await isPortFree(port)).toBe(false);
    expect(await findFreePort(port)).toBeGreaterThan(port);
  });
});

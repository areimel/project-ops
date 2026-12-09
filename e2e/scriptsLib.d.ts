// Types for the plain .mjs helpers the capture scripts and the e2e fixture share.
declare module "*/scripts/lib/display.mjs" {
  export const DISPLAY_NUM: string;
  export function ensureDisplay(): Promise<void>;
  export function takeLock(): Promise<void>;
  export function dropLock(): void;
}
declare module "*/scripts/lib/seed.mjs" {
  export function seedProfile(dir: string, opts?: { light?: boolean }): void;
}
declare module "*/scripts/lib/freePort.mjs" {
  export function isPortFree(port: number): Promise<boolean>;
  export function findFreePort(start: number, tries?: number, probe?: (port: number) => Promise<boolean>): Promise<number>;
}

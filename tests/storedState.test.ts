import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { loadStored, saveStored, updateStored } from "../renderer/utils/storedState";

// No DOM here: a minimal in-memory localStorage stands in for the browser's, and is removed afterwards.
type Stub = { getItem(k: string): string | null; setItem(k: string, v: string): void };
const KEY = "test.stored.v1";
const heal = (raw: unknown): { n: number } =>
  raw && typeof raw === "object" && typeof (raw as { n?: unknown }).n === "number" ? { n: (raw as { n: number }).n } : { n: 0 };

let hadOwn = false;
let previous: unknown;
let store: Map<string, string>;
let failWrites = false;

beforeEach(() => {
  hadOwn = Object.prototype.hasOwnProperty.call(globalThis, "localStorage");
  previous = (globalThis as { localStorage?: unknown }).localStorage;
  store = new Map();
  failWrites = false;
  const stub: Stub = {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => { if (failWrites) throw new Error("quota"); store.set(k, v); },
  };
  (globalThis as { localStorage?: Stub }).localStorage = stub;
});

afterEach(() => {
  if (hadOwn) (globalThis as { localStorage?: unknown }).localStorage = previous;
  else delete (globalThis as { localStorage?: unknown }).localStorage;
});

describe("loadStored", () => {
  it("heals null for a missing key", () => {
    expect(loadStored(KEY, heal)).toEqual({ n: 0 });
  });
  it("parses and heals a stored value", () => {
    store.set(KEY, JSON.stringify({ n: 4 }));
    expect(loadStored(KEY, heal)).toEqual({ n: 4 });
  });
  it("heals null when the stored text is not JSON", () => {
    store.set(KEY, "{not json");
    expect(loadStored(KEY, heal)).toEqual({ n: 0 });
  });
  it("heals null when storage throws", () => {
    (globalThis as { localStorage?: unknown }).localStorage = {
      getItem: () => { throw new Error("denied"); },
      setItem: () => undefined,
    };
    expect(loadStored(KEY, heal)).toEqual({ n: 0 });
  });
});

describe("saveStored", () => {
  it("writes JSON under the key", () => {
    saveStored(KEY, { n: 2 });
    expect(store.get(KEY)).toBe(JSON.stringify({ n: 2 }));
  });
  it("ignores a failed write", () => {
    failWrites = true;
    expect(() => saveStored(KEY, { n: 2 })).not.toThrow();
    expect(store.has(KEY)).toBe(false);
  });
});

describe("updateStored", () => {
  it("loads, changes and saves", () => {
    store.set(KEY, JSON.stringify({ n: 1 }));
    updateStored(KEY, heal, (v) => ({ n: v.n + 1 }));
    expect(JSON.parse(store.get(KEY) ?? "null")).toEqual({ n: 2 });
  });
  it("starts from the healed default when nothing is stored", () => {
    updateStored(KEY, heal, (v) => ({ n: v.n + 5 }));
    expect(JSON.parse(store.get(KEY) ?? "null")).toEqual({ n: 5 });
  });
});

import { describe, expect, it, vi } from "vitest";
import { createHandlerRegistry } from "../renderer/shell/handlerRegistry";

describe("handler registry", () => {
  it("runs a registered handler and reports unknown ids", () => {
    const r = createHandlerRegistry();
    const a = vi.fn();
    r.register({ "x.a": a });
    expect(r.has("x.a")).toBe(true);
    expect(r.run("x.a")).toBe(true);
    expect(a).toHaveBeenCalledOnce();
    expect(r.run("x.none")).toBe(false);
    expect(r.has("toString")).toBe(false);
  });
  it("lets the newest registration win and restores the older one when it goes", () => {
    const r = createHandlerRegistry();
    const first = vi.fn(), second = vi.fn();
    r.register({ "x.a": first });
    const off = r.register({ "x.a": second });
    r.run("x.a");
    expect(second).toHaveBeenCalledOnce();
    off();
    r.run("x.a");
    expect(first).toHaveBeenCalledOnce();
  });
  it("updates `table` in place", () => {
    const r = createHandlerRegistry();
    const t = r.table;
    const off = r.register({ "x.a": () => {} });
    expect(Object.keys(t)).toEqual(["x.a"]);
    off();
    expect(Object.keys(t)).toEqual([]);
  });
  it("runs a pending id once, after a later register adds it", () => {
    const r = createHandlerRegistry();
    const a = vi.fn();
    r.runWhenReady("x.a");
    expect(a).not.toHaveBeenCalled();
    r.register({ "x.b": () => {} });
    expect(a).not.toHaveBeenCalled();
    r.register({ "x.a": a });
    expect(a).toHaveBeenCalledOnce();
    r.register({ "x.c": () => {} });
    expect(a).toHaveBeenCalledOnce();
  });
  it("runs at once when the id is already registered", () => {
    const r = createHandlerRegistry();
    const a = vi.fn();
    r.register({ "x.a": a });
    r.runWhenReady("x.a");
    expect(a).toHaveBeenCalledOnce();
    r.register({ "x.b": () => {} });
    expect(a).toHaveBeenCalledOnce();
  });
  it("keeps only the latest pending id", () => {
    const r = createHandlerRegistry();
    const a = vi.fn(), b = vi.fn();
    r.runWhenReady("x.a");
    r.runWhenReady("x.b");
    r.register({ "x.a": a });
    expect(a).not.toHaveBeenCalled();
    expect(b).not.toHaveBeenCalled();
    r.register({ "x.b": b });
    expect(b).toHaveBeenCalledOnce();
    expect(a).not.toHaveBeenCalled();
  });
  it("clearPending cancels a pending id", () => {
    const r = createHandlerRegistry();
    const a = vi.fn();
    r.runWhenReady("x.a");
    r.clearPending();
    r.register({ "x.a": a });
    expect(a).not.toHaveBeenCalled();
  });
});

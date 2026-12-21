import { describe, expect, it } from "vitest";
import { holdsLink, homeRoute, leavesScreen, routeFor, routerReducer, type Route } from "../renderer/shell/router";

const IDS = ["projects", "other"];
const home: Route = { view: "app", appId: "projects", recordId: null };

describe("routerReducer", () => {
  it("goes home (the first app) and to settings", () => {
    expect(routerReducer({ view: "settings", page: "general" }, { type: "home" }, IDS)).toEqual(home);
    expect(routerReducer(home, { type: "settings" }, IDS)).toEqual({ view: "settings", page: "general" });
    expect(homeRoute(IDS)).toEqual(home);
  });
  it("opens a known app, with or without a record", () => {
    expect(routerReducer(home, { type: "open", appId: "other" }, IDS)).toEqual({ view: "app", appId: "other", recordId: null });
    expect(routerReducer(home, { type: "open", appId: "projects", recordId: "abc" }, IDS)).toEqual({ view: "app", appId: "projects", recordId: "abc" });
  });
  it("sends an unknown app to the first app", () => {
    expect(routerReducer({ view: "settings", page: "general" }, { type: "open", appId: "gone" }, IDS)).toEqual(home);
  });
  it("opens a named settings page, from an action or a deep link", () => {
    expect(routerReducer(home, { type: "settings", page: "about" }, IDS)).toEqual({ view: "settings", page: "about" });
    expect(routerReducer(home, { type: "deep-link", link: { view: "settings", page: "plugin.hello" } }, IDS))
      .toEqual({ view: "settings", page: "plugin.hello" });
  });
  it("maps deep links, and unknown apps or missing ids go to the first app", () => {
    expect(routerReducer(home, { type: "deep-link", link: { view: "settings" } }, IDS)).toEqual({ view: "settings", page: "general" });
    expect(routerReducer({ view: "settings", page: "general" }, { type: "deep-link", link: { view: "home" } }, IDS)).toEqual(home);
    expect(routerReducer(home, { type: "deep-link", link: { view: "app", appId: "projects", recordId: "r1" } }, IDS))
      .toEqual({ view: "app", appId: "projects", recordId: "r1" });
    expect(routerReducer(home, { type: "deep-link", link: { view: "app", appId: "nope" } }, IDS)).toEqual(home);
    expect(routerReducer(home, { type: "deep-link", link: { view: "app" } }, IDS)).toEqual(home);
  });
});

describe("leavesScreen", () => {
  it("is false when the same app stays open (a deep link to another record)", () => {
    expect(leavesScreen(home, { ...home, recordId: "r2" })).toBe(false);
  });
  it("is true for another app or settings, and coming back from settings", () => {
    expect(leavesScreen(home, { view: "app", appId: "other", recordId: null })).toBe(true);
    expect(leavesScreen(home, { view: "settings", page: "general" })).toBe(true);
    expect(leavesScreen({ view: "settings", page: "general" }, home)).toBe(true);
  });
  it("is false between settings subpages", () => {
    expect(leavesScreen({ view: "settings", page: "general" }, { view: "settings", page: "about" })).toBe(false);
  });
});

describe("routeFor", () => {
  it("sends an app route whose app is gone home, and leaves the others alone", () => {
    expect(routeFor({ view: "app", appId: "gone", recordId: "r" }, IDS)).toEqual(home);
    const known: Route = { view: "app", appId: "other", recordId: null };
    expect(routeFor(known, IDS)).toBe(known);
    const settings: Route = { view: "settings", page: "general" };
    expect(routeFor(settings, IDS)).toBe(settings);
  });
});

describe("holdsLink", () => {
  const hello = { view: "app", appId: "hello" } as const;
  it("holds a link to an unknown app until plugins have finished", () => {
    expect(holdsLink(hello, IDS, { settings: true, plugins: false })).toBe(true);
    expect(holdsLink(hello, IDS, { settings: true, plugins: true })).toBe(false);
  });
  it("does not hold a known app once settings have loaded", () => {
    expect(holdsLink({ view: "app", appId: "other" }, IDS, { settings: true, plugins: false })).toBe(false);
  });
  it("holds every link until settings have loaded", () => {
    expect(holdsLink({ view: "app", appId: "other" }, IDS, { settings: false, plugins: true })).toBe(true);
    expect(holdsLink({ view: "settings" }, IDS, { settings: false, plugins: false })).toBe(true);
  });
  it("holds a plugin settings page until plugins have finished, but not a plain page", () => {
    expect(holdsLink({ view: "settings", page: "plugin.x" }, IDS, { settings: true, plugins: false })).toBe(true);
    expect(holdsLink({ view: "settings", page: "plugin.x" }, IDS, { settings: true, plugins: true })).toBe(false);
    expect(holdsLink({ view: "settings", page: "about" }, IDS, { settings: true, plugins: false })).toBe(false);
  });
  it("does not hold home or settings links once settings have loaded", () => {
    expect(holdsLink({ view: "home" }, IDS, { settings: true, plugins: false })).toBe(false);
    expect(holdsLink({ view: "settings" }, IDS, { settings: true, plugins: false })).toBe(false);
  });
});

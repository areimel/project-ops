import { describe, expect, it } from "vitest";
import { applyCollections, buildBundle, clearCollections, COLLECTION_NAMES, exportCollections, healBundle } from "../../electron/store/bundle";
import { PARENT_FIRST } from "../../electron/store/mappers";
import { createCollection } from "../../electron/store/collectionCore";
import { brand } from "../../shared/brand";
import { projectSpec, rootSpec } from "../../shared/projects";
import { noteSpec } from "../../shared/notes/notes";
import { taskSpec } from "../../shared/tasks/tasks";
import { resourceLinkSpec } from "../../shared/resources/links";
import { defaultSettings } from "../../shared/settings";

const stores = () => ({ projects: createCollection(projectSpec), "project-roots": createCollection(rootSpec) });
const wrap = (collections: unknown, extra: object = {}) => ({ format: brand.packageName, version: 1, collections, ...extra });

describe("bundle", () => {
  it("round-trips projects and roots through JSON into fresh collections", () => {
    const a = stores();
    const root = a["project-roots"].create({ path: "/home/x/code" });
    const p = a.projects.create({ path: "/home/x/code/app", rootId: root.id, favorite: true });
    const hidden = a.projects.create({ path: "/home/x/code/old", rootId: root.id });
    a.projects.update(hidden.id, { hidden: true });
    const settings = { ...defaultSettings(), mode: "dark" as const };

    const json = JSON.stringify(buildBundle(settings, exportCollections(a), new Date("2026-11-17T10:00:00Z")));
    const bundle = healBundle(JSON.parse(json));
    expect(bundle?.exportedAt).toBe("2026-11-17T10:00:00.000Z");
    expect(bundle?.settings).toEqual(settings);
    expect(Object.keys(bundle?.collections ?? {}).sort()).toEqual(["project-roots", "projects"]);

    const b = stores();
    const counts = applyCollections(bundle!, b);
    expect(counts).toEqual({ projects: 2, "project-roots": 1 });
    expect(b.projects.list()).toEqual(a.projects.list());
    expect(b["project-roots"].list()).toEqual(a["project-roots"].list());
    expect(b.projects.get(p.id)?.path).toBe("/home/x/code/app");
  });

  it("a partial file replaces only the collections it contains", () => {
    const a = stores();
    a.projects.create({ path: "/a" });
    const root = a["project-roots"].create({ path: "/r" });
    const bundle = healBundle(wrap({ projects: [{ path: "/b" }, { path: "/c" }] }));
    expect(Object.keys(bundle?.collections ?? {})).toEqual(["projects"]);
    expect(applyCollections(bundle!, a)).toEqual({ projects: 2 });
    expect(a.projects.list().map((r) => r.path)).toEqual(["/b", "/c"]);
    expect(a["project-roots"].list().map((r) => r.id)).toEqual([root.id]);
  });

  it("carries resource links, healed on import", () => {
    const s = { ...stores(), "resource-links": createCollection(resourceLinkSpec) };
    const bundle = healBundle(wrap({ "resource-links": [
      { name: "Netlify", url: "https://app.netlify.com", group: "Hosting" }, { name: "Bad", url: "http://x.test" }, { url: "https://x.test" },
    ] }));
    expect(applyCollections(bundle!, s)).toEqual({ "resource-links": 1 });
    expect(s["resource-links"].list()[0]).toMatchObject({ name: "Netlify", url: "https://app.netlify.com/", group: "Hosting" });
  });

  it("carries notes, healed on import, and a file without them leaves them alone", () => {
    const s = { ...stores(), "dashboard-notes": createCollection(noteSpec) };
    s["dashboard-notes"].create({ kind: "note", text: "keep", done: false });
    applyCollections(healBundle(wrap({ projects: [] }))!, s);
    expect(s["dashboard-notes"].list()).toHaveLength(1);
    const bundle = healBundle(wrap({ "dashboard-notes": [{ kind: "todo", text: " a " }, { text: "" }, 5] }));
    expect(applyCollections(bundle!, s)).toEqual({ "dashboard-notes": 1 });
    expect(s["dashboard-notes"].list()[0]).toMatchObject({ kind: "todo", text: "a", done: false });
  });

  it("carries tasks in order, healed on import, and a file without them leaves them alone", () => {
    const s = { ...stores(), tasks: createCollection(taskSpec) };
    s.tasks.create({ title: "keep", status: "doing" });
    applyCollections(healBundle(wrap({ projects: [] }))!, s);
    expect(s.tasks.list()).toHaveLength(1);
    const bundle = healBundle(wrap({ tasks: [{ title: " b ", status: "done", priority: "high" }, { title: "" }, 5, { title: "a", status: "nope" }] }));
    expect(applyCollections(bundle!, s)).toEqual({ tasks: 2 });
    expect(s.tasks.list().map((t) => [t.title, t.status, t.priority])).toEqual([["b", "done", "high"], ["a", "todo", "normal"]]);
  });

  it("garbage records are dropped and counted after healing", () => {
    const bundle = healBundle(wrap({ projects: [{ path: "/ok" }, 5, null, "x", {}, { path: "" }], "project-roots": "no" }));
    const s = stores();
    expect(applyCollections(bundle!, s)).toEqual({ projects: 1 });
    expect(s.projects.list().map((r) => r.path)).toEqual(["/ok"]);
  });

  it("ignores unknown collections and refuses other formats", () => {
    expect(healBundle(wrap({ notes: [1], evil: [1], constructor: [1] }))?.collections).toEqual({});
    for (const raw of [undefined, null, 5, [], {}, wrap({}, { format: "other-app" }), wrap({}, { version: 2 }), wrap({}, { version: "1" })]) {
      expect(healBundle(raw), JSON.stringify(raw)).toBeNull();
    }
  });

  it("a newer-version collection refuses the whole import before anything is replaced", () => {
    const s = stores();
    s.projects.create({ path: "/keep" });
    const newer = createCollection(rootSpec, { read: () => ({ version: 99, items: [] }) });
    const bundle = healBundle(wrap({ projects: [{ path: "/new" }], "project-roots": [{ path: "/r" }] }));
    expect(() => applyCollections(bundle!, { projects: s.projects, "project-roots": newer })).toThrow(/newer version/);
    expect(s.projects.list().map((r) => r.path)).toEqual(["/keep"]);
  });

  it("a failed later write puts back the collections already replaced and rethrows", () => {
    const s = stores();
    s.projects.create({ path: "/keep" });
    const before = s.projects.list();
    const failing = { list: () => [], replaceAll: () => { throw new Error("disk full"); }, clear: () => undefined };
    const bundle = healBundle(wrap({ projects: [{ path: "/new" }], "project-roots": [{ path: "/r" }] }));
    expect(() => applyCollections(bundle!, { projects: s.projects, "project-roots": failing })).toThrow("disk full");
    expect(s.projects.list()).toEqual(before);
  });

  it("a failed settings step puts every replaced collection back", () => {
    const s = stores();
    s.projects.create({ path: "/keep" });
    const root = s["project-roots"].create({ path: "/r" });
    const bundle = healBundle(wrap({ projects: [{ path: "/new" }], "project-roots": [] }));
    expect(() => applyCollections(bundle!, s, () => { throw new Error("settings"); })).toThrow("settings");
    expect(s.projects.list().map((r) => r.path)).toEqual(["/keep"]);
    expect(s["project-roots"].list().map((r) => r.id)).toEqual([root.id]);
    let ran = false;
    expect(applyCollections(bundle!, s, () => { ran = true; })).toEqual({ projects: 1, "project-roots": 0 });
    expect(ran).toBe(true);
  });

  it("an empty list in the file empties that collection; reset clears all", () => {
    const s = stores();
    s.projects.create({ path: "/a" });
    s["project-roots"].create({ path: "/r" });
    expect(applyCollections(healBundle(wrap({ projects: [] }))!, s)).toEqual({ projects: 0 });
    expect(s["project-roots"].list()).toHaveLength(1);
    clearCollections(s);
    expect(s["project-roots"].list()).toEqual([]);
  });
});

describe("collection order", () => {
  it("COLLECTION_NAMES is parent-first and matches the table definitions", () => {
    expect(COLLECTION_NAMES).toEqual(["project-roots", "projects", "resource-links", "dashboard-notes", "tasks"]);
    expect(COLLECTION_NAMES).toEqual(PARENT_FIRST);
  });

  it("clear runs children first", () => {
    const order: string[] = [];
    const fake = (name: string) => ({ list: () => [], replaceAll: () => undefined, clear: () => { order.push(name); } });
    clearCollections({ projects: fake("projects"), tasks: fake("tasks"), "project-roots": fake("project-roots") });
    expect(order).toEqual(["tasks", "projects", "project-roots"]);
  });
});

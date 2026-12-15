import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { applyCollections, buildBundle, exportCollections } from "../../electron/store/bundle";
import { createCollection } from "../../electron/store/collectionCore";
import { TABLE_DEFS } from "../../electron/store/mappers";
import { configure, migrate, userVersion } from "../../electron/store/sql/dbCore";
import { createSqlIo } from "../../electron/store/sql/sqlIo";
import { brand } from "../../shared/brand";
import { keyringUsable, snapshotTokenRows } from "../../electron/store/tokensCore";
import { defaultSettings, healSettingsPatch } from "../../shared/settings";
import { serviceSpec } from "../../shared/usage/services";

function setup() {
  const db = new DatabaseSync(":memory:");
  configure(db); migrate(db);
  const open = () => createCollection(serviceSpec, createSqlIo({ db: () => db, def: TABLE_DEFS.services, version: 1, newer: () => false }));
  return { db, open };
}
const meter = (key: string, used: number | null) => ({ key, label: key, unit: "GB", period: "none", used, limit: 10.5 });

describe("services store", () => {
  it("migration 003 applies", () => {
    const { db } = setup();
    expect(userVersion(db)).toBeGreaterThanOrEqual(3);
    const names = (db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[]).map((r) => r.name);
    expect(names).toEqual(expect.arrayContaining(["services", "service_meters", "service_tokens"]));
  });

  it("round-trips a service and keeps the meters in order", () => {
    const { open } = setup();
    const made = open().create({
      name: "Box", plan: "Pro", renewal: "2027-03-01", url: "https://box.example.com", notes: "n\nm",
      meters: [meter("zeta", 1), meter("alpha", null), meter("mid", 2.5)],
    });
    const back = open().list();
    expect(back).toEqual([made]);
    expect(back[0].meters.map((m) => m.key)).toEqual(["zeta", "alpha", "mid"]);
    expect(back[0].meters[2].used).toBe(2.5);
    expect(back[0].meters[1].used).toBeNull();
  });

  it("an update keeps the service's token row; a remove deletes it", () => {
    const { db, open } = setup();
    const c = open();
    const s = c.create({ name: "Box" });
    db.prepare("INSERT INTO service_tokens (service_id, cipher) VALUES (?, ?)").run(s.id, Buffer.from([1, 2, 3]));
    const other = c.create({ name: "Other" });
    c.update(s.id, { name: "Box 2", meters: [meter("a", 1)] });
    c.update(other.id, { plan: "x" });
    c.reorder?.([other.id, s.id]);
    const count = () => (db.prepare("SELECT COUNT(*) AS n FROM service_tokens").get() as { n: number }).n;
    expect(count()).toBe(1);
    c.remove(s.id);
    expect(count()).toBe(0);
  });

  it("a whole-list write keeps tokens of surviving ids and drops the rest", () => {
    const { db, open } = setup();
    const c = open();
    const a = c.create({ name: "A" });
    const b = c.create({ name: "B" });
    for (const id of [a.id, b.id]) db.prepare("INSERT INTO service_tokens (service_id, cipher) VALUES (?, ?)").run(id, Buffer.from([9]));
    c.replaceAll(c.list().filter((x) => x.id === a.id).map((x) => ({ ...x, notes: "changed" })));
    const ids = (db.prepare("SELECT service_id FROM service_tokens").all() as { service_id: string }[]).map((r) => r.service_id);
    expect(ids).toEqual([a.id]);
  });

  it("the export bundle carries services but no tokens", () => {
    const { db, open } = setup();
    const c = open();
    const s = c.create({ name: "Box" });
    db.prepare("INSERT INTO service_tokens (service_id, cipher) VALUES (?, ?)").run(s.id, Buffer.from("secret-cipher"));
    const json = JSON.stringify(buildBundle(defaultSettings(), exportCollections({ services: c })));
    expect(json).toContain("Box");
    expect(json).not.toContain("secret-cipher");
    expect(json).not.toContain("cipher");
    expect(json).not.toContain("service_tokens");
  });
});

describe("keyringUsable", () => {
  it("rejects weak Linux backends", () => {
    expect(keyringUsable(false, "linux", "gnome_libsecret")).toBe(false);
    expect(keyringUsable(true, "linux", "basic_text")).toBe(false);
    expect(keyringUsable(true, "linux", "unknown")).toBe(false);
    expect(keyringUsable(true, "linux", null)).toBe(false);
    expect(keyringUsable(true, "linux", "kwallet6")).toBe(true);
    expect(keyringUsable(true, "darwin", null)).toBe(true);
  });
});

describe("usageRefreshHours setting", () => {
  it("defaults to 6 and heals 0..168 integers only", () => {
    expect(defaultSettings().usageRefreshHours).toBe(6);
    expect(healSettingsPatch({ usageRefreshHours: 0 })).toEqual({ usageRefreshHours: 0 });
    expect(healSettingsPatch({ usageRefreshHours: 168 })).toEqual({ usageRefreshHours: 168 });
    for (const bad of [169, -1, 1.5, "6", null]) expect(healSettingsPatch({ usageRefreshHours: bad })).toEqual({});
  });
});

describe("failed import keeps service tokens", () => {
  const cipher = (n: number) => new Uint8Array([n, n + 1, n + 2]);
  const rows = (db: DatabaseSync) => db.prepare("SELECT service_id, cipher FROM service_tokens ORDER BY service_id").all().map((r) => ({ id: r.service_id, c: [...(r.cipher as Uint8Array)] }));

  function seeded() {
    const { db, open } = setup();
    const store = open();
    const a = store.create({ name: "A", meters: [] });
    const b = store.create({ name: "B", meters: [] });
    db.prepare("INSERT INTO service_tokens (service_id, cipher) VALUES (?, ?)").run(a.id, cipher(1));
    db.prepare("INSERT INTO service_tokens (service_id, cipher) VALUES (?, ?)").run(b.id, cipher(10));
    return { db, store, a, b };
  }
  const file = (items: unknown[]) => ({ format: brand.packageName, version: 1, exportedAt: "", settings: {}, collections: { services: items } });

  it("a failing settings step restores the tokens of services the file lacked", () => {
    const { db, store, a, b } = seeded();
    const before = rows(db);
    expect(() => applyCollections(file([{ id: b.id, name: "B" }]), { services: store }, () => { throw new Error("settings failed"); }, () => snapshotTokenRows(db)))
      .toThrow("settings failed");
    expect(store.list().map((s) => s.id)).toEqual([a.id, b.id]);
    expect(rows(db)).toEqual(before);
  });

  it("a successful import keeps tokens of services that remain and drops the others", () => {
    const { db, store, b } = seeded();
    applyCollections(file([{ id: b.id, name: "B2" }]), { services: store }, undefined, () => snapshotTokenRows(db));
    expect(rows(db)).toEqual([{ id: b.id, c: [10, 11, 12] }]);
  });
});

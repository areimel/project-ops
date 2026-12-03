// A CollectionIo over SQLite tables. The pure collection core keeps working on whole lists; this io turns each
// write into row-level changes by diffing against the last list it read or wrote. Pure (takes a DatabaseSync).
import type { DatabaseSync } from "node:sqlite";
import type { CollectionIo } from "../collectionCore";
import { transaction } from "./dbCore";
import type { TableDef } from "./tableDef";
import { deleteAll, deleteRecord, insertRecord, readAll, setPosition, updateRecord } from "./tableEngine";

type Rec = Record<string, unknown>;
interface Snapshot { json: Map<string, string>; index: Map<string, number> }

/** JSON with sorted keys, so a record read from a row and the same record built by heal() compare equal. */
function stable(v: unknown): string {
  return JSON.stringify(v, (_k, x) => (x !== null && typeof x === "object" && !Array.isArray(x)
    ? Object.fromEntries(Object.entries(x as Rec).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
    : x));
}

function snapshot(items: Rec[]): Snapshot {
  const json = new Map<string, string>();
  const index = new Map<string, number>();
  items.forEach((r, i) => { json.set(r.id as string, stable(r)); index.set(r.id as string, i); });
  return { json, index };
}

export function createSqlIo(opts: {
  db: () => DatabaseSync; def: TableDef; version: number; newer: () => boolean; now?: () => number; newId?: () => string;
}): CollectionIo {
  let last: Snapshot | null = null;

  return {
    read() {
      if (opts.newer()) return { version: opts.version + 1, items: [] };   // the tables may not match this code
      const items = readAll(opts.db(), opts.def);
      last = snapshot(items);
      return { version: opts.version, items };
    },
    write(envelope) {
      const db = opts.db();
      const items = envelope.items as Rec[];
      const before = last ?? snapshot(readAll(db, opts.def));
      const after = snapshot(items);
      transaction(db, () => {
        for (const id of before.json.keys()) if (!after.json.has(id)) deleteRecord(db, opts.def, id);
        items.forEach((r, i) => {
          const id = r.id as string;
          const old = before.json.get(id);
          if (old === undefined) insertRecord(db, opts.def, r, i);
          else if (old !== after.json.get(id)) updateRecord(db, opts.def, r, i);
          else if (before.index.get(id) !== i) setPosition(db, opts.def, id, i);
        });
      });
      last = after;                       // only after the commit: a failed write leaves the snapshot as it was
    },
    remove() {
      transaction(opts.db(), () => deleteAll(opts.db(), opts.def));
      last = snapshot([]);
    },
    now: opts.now,
    newId: opts.newId,
  };
}

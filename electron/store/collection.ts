import type { CollectionSpec } from "../../shared/collections/base";
import { createCollection, type Collection } from "./collectionCore";
import { getDb, isDbNewer } from "./db";
import { isLegacyNewer } from "./legacyImport";
import { TABLE_DEFS } from "./mappers";
import { createSqlIo } from "./sql/sqlIo";

export type { Collection };
export { createCollection };

const cache = new Map<string, Collection<unknown>>();

/** Lazily created, one per spec name; reads and writes the spec's tables in the app database (mappers/). */
export function openCollection<F>(spec: CollectionSpec<F>): Collection<F> {
  let c = cache.get(spec.name);
  if (!c) {
    const def = TABLE_DEFS[spec.name];
    if (def === undefined) throw new Error(`No table for the ${spec.name} collection`);
    c = createCollection<unknown>(spec as CollectionSpec<unknown>, createSqlIo({
      db: getDb, def, version: spec.version, newer: () => isDbNewer() || isLegacyNewer(spec.name),
    }));
    cache.set(spec.name, c);
  }
  return c as Collection<F>;
}

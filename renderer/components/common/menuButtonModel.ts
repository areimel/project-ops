/** One entry of a flat menu, as far as keyboard movement is concerned. */
export interface NavItem { disabled?: boolean }

export interface FlatItem<T> { item: T; group: number; index: number }

/** Every item of every group in reading order, each with its group and flat index. */
export function flatten<T>(groups: ReadonlyArray<{ items: readonly T[] }>): FlatItem<T>[] {
  const out: FlatItem<T>[] = [];
  groups.forEach((g, group) => g.items.forEach((item) => out.push({ item, group, index: out.length })));
  return out;
}

export function firstEnabled(items: readonly NavItem[]): number {
  return items.findIndex((i) => !i.disabled);
}

export function lastEnabled(items: readonly NavItem[]): number {
  for (let i = items.length - 1; i >= 0; i--) if (!items[i].disabled) return i;
  return -1;
}

/** The next enabled index from `from` in direction `dir`, wrapping; -1 when nothing is enabled. `from` of -1 starts at an end. */
export function nextEnabled(items: readonly NavItem[], from: number, dir: 1 | -1): number {
  const n = items.length;
  if (n === 0) return -1;
  let i = from < 0 || from >= n ? (dir === 1 ? -1 : n) : from;
  for (let step = 0; step < n; step++) {
    i = (i + dir + n) % n;
    if (!items[i].disabled) return i;
  }
  return -1;
}

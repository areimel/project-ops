/** Sort by name, A to Z, case-insensitive, numbers in order ("Site 2" before "Site 10"). */
export const byName = (a: { name: string }, b: { name: string }): number =>
  a.name.localeCompare(b.name, undefined, { sensitivity: "base", numeric: true });

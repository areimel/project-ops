/** Pure helpers for the common graphics (barcode, serial). */

/** "PO-" plus the first 12 hex characters of the id in groups of four. Non-hex characters are dropped. */
export function fileSerial(id: string): string {
  const hex = id.toUpperCase().replace(/[^0-9A-F]/g, "").slice(0, 12).padEnd(12, "0");
  return `PO-${hex.slice(0, 4)}-${hex.slice(4, 8)}-${hex.slice(8, 12)}`;
}

export interface Bar { x: number; w: number }

/** Deterministic bars from the hex nibbles of the id, with a guard bar at each end. */
export function barcodeBars(id: string): { bars: Bar[]; width: number } {
  const nibbles = id.toLowerCase().replace(/[^0-9a-f]/g, "").split("").map((c) => parseInt(c, 16));
  if (nibbles.length === 0) nibbles.push(0);
  const bars: Bar[] = [];
  let x = 0;
  const add = (w: number, gap: number) => { bars.push({ x, w }); x += w + gap; };
  add(1, 1); add(1, 2); // start guard
  for (const n of nibbles) add((n & 3) % 3 + 1, ((n >> 2) & 1) + 1);
  add(1, 1); add(1, 0); // end guard
  return { bars, width: x };
}

/** Splits "DT-0023" at the last "-" into its code and number. With no "-" the code is empty. */
export function splitSerial(serial: string): { code: string; no: string } {
  const i = serial.lastIndexOf("-");
  return i < 0 ? { code: "", no: serial } : { code: serial.slice(0, i), no: serial.slice(i + 1) };
}

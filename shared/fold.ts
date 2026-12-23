/** Lowercase and strip accents, so "Café" matches "cafe". Search and tag matching on every screen use it. */
export function fold(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

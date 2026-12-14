// The news refresh interval choices for Settings. Pure.
import type { Option } from "../components/common/Dropdown";

export const NEWS_REFRESH_CHOICES: readonly Option<number>[] = [
  { value: 0, label: "Off" },
  { value: 15, label: "15 minutes" },
  { value: 30, label: "30 minutes" },
  { value: 60, label: "1 hour" },
  { value: 180, label: "3 hours" },
  { value: 360, label: "6 hours" },
];

/** A stored value outside the list (an imported file) gets its own entry, so the dropdown never shows a wrong choice. */
export function newsRefreshOptions(current: number): Option<number>[] {
  if (NEWS_REFRESH_CHOICES.some((o) => o.value === current)) return [...NEWS_REFRESH_CHOICES];
  const own = { value: current, label: current % 60 === 0 ? `${current / 60} hours` : `${current} minutes` };
  return [...NEWS_REFRESH_CHOICES, own].sort((a, b) => a.value - b.value);
}

export const newsRefreshLabel = (current: number): string =>
  newsRefreshOptions(current).find((o) => o.value === current)?.label ?? "Off";

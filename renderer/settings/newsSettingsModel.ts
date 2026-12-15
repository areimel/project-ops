// The news refresh interval choices for Settings. Pure.
import type { Option } from "../components/common/Dropdown";
import { intervalLabel, intervalOptions } from "./intervalOptions";

export const NEWS_REFRESH_CHOICES: readonly Option<number>[] = [
  { value: 0, label: "Off" },
  { value: 15, label: "15 minutes" },
  { value: 30, label: "30 minutes" },
  { value: 60, label: "1 hour" },
  { value: 180, label: "3 hours" },
  { value: 360, label: "6 hours" },
];

/** A stored value outside the list (an imported file) gets its own entry, so the dropdown never shows a wrong choice. */
export const newsRefreshOptions = (current: number): Option<number>[] => intervalOptions(NEWS_REFRESH_CHOICES, current);

export const newsRefreshLabel = (current: number): string => intervalLabel(NEWS_REFRESH_CHOICES, current, "Off");

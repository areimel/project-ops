// The automatic scan interval choices for Settings > Projects, longest first. Pure.
import type { Option } from "../components/common/Dropdown";
import { intervalLabel, intervalOptions, minutesLabel } from "./intervalOptions";

export const SCAN_INTERVAL_CHOICES: readonly Option<number>[] =
  [120, 60, 30, 15, 5, 1].map((value) => ({ value, label: minutesLabel(value) }));

export const scanIntervalOptions = (current: number): Option<number>[] => intervalOptions(SCAN_INTERVAL_CHOICES, current);

export const scanIntervalLabel = (current: number): string => intervalLabel(SCAN_INTERVAL_CHOICES, current, minutesLabel(current));

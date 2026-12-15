// Interval pickers in Settings (news refresh, automatic scan): the fixed choices, plus the stored value as its own
// entry when it is not one of them (an imported file), so a dropdown never shows a wrong choice. Pure.
import type { Option } from "../components/common/Dropdown";

/** "1 minute", "15 minutes", "1 hour", "2 hours"; a value that is not whole hours stays in minutes. */
export function minutesLabel(minutes: number): string {
  if (minutes >= 60 && minutes % 60 === 0) {
    const h = minutes / 60;
    return h === 1 ? "1 hour" : `${h} hours`;
  }
  return minutes === 1 ? "1 minute" : `${minutes} minutes`;
}

/** The choices, with `current` added in the choices' own order (rising or falling) when it is not among them. */
export function intervalOptions(choices: readonly Option<number>[], current: number): Option<number>[] {
  if (choices.some((o) => o.value === current)) return [...choices];
  const falling = choices.length > 1 && choices[0]!.value > choices[choices.length - 1]!.value;
  const all = [...choices, { value: current, label: minutesLabel(current) }];
  return all.sort((a, b) => (falling ? b.value - a.value : a.value - b.value));
}

/** The label of `current` among the options; `fallback` when there is none. */
export function intervalLabel(choices: readonly Option<number>[], current: number, fallback: string): string {
  return intervalOptions(choices, current).find((o) => o.value === current)?.label ?? fallback;
}

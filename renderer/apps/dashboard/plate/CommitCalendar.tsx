import { useLayoutEffect, useRef } from "react";
import { ActivityCalendar, type DayName, type ThemeInput } from "react-activity-calendar";
import { resolveMode } from "../../../../shared/theme";
import { useSetting } from "../../../hooks/useSettings";
import { useSystemDark } from "../../../theme/useTheme";
import { calendarDayText, CALENDAR_LEVELS, type CommitCalendar as Calendar } from "../intelModel";

// Two stops: the library mixes the levels between them (color-mix), so the scale follows the theme and the accent.
const STOPS = ["var(--surface-raised)", "var(--accent)"];
const THEME: ThemeInput = { light: STOPS, dark: STOPS };
const WEEKDAYS: DayName[] = ["mon", "wed", "fri"];
const LABELS = { legend: { less: "Less", more: "More" } };
const TOOLTIPS = { activity: { text: calendarDayText, placement: "top" as const } };

/** A GitHub-style year of commits per day (react-activity-calendar), scrolled so today is in view. */
export function CommitCalendar({ calendar }: { calendar: Calendar }) {
  const [modeSetting] = useSetting("mode");
  const mode = resolveMode(modeSetting, useSystemDark());
  const ref = useRef<HTMLElement>(null);
  // Keep today in view. The library sets the SVG's left margin after measuring the weekday labels, which widens the
  // scroll area without resizing anything, so watch the SVG's attributes as well as the card's size.
  useLayoutEffect(() => {
    const scroller = ref.current?.querySelector<HTMLElement>(".react-activity-calendar__scroll-container");
    if (!scroller) return;
    const toEnd = () => { scroller.scrollLeft = scroller.scrollWidth; };
    toEnd();
    const resize = new ResizeObserver(toEnd);
    resize.observe(scroller);
    const mutate = new MutationObserver(toEnd);
    mutate.observe(scroller, { attributes: true, subtree: true, attributeFilter: ["style", "width"] });
    return () => { resize.disconnect(); mutate.disconnect(); };
  }, []);
  return (
    <div className="dashboard-calendar">
      <div aria-hidden="true">
        <ActivityCalendar
          ref={ref}
          data={calendar.days}
          maxLevel={CALENDAR_LEVELS}
          theme={THEME}
          colorScheme={mode}
          blockSize={10}
          blockMargin={3}
          blockRadius={2}
          fontSize={11}
          weekStart={0}
          showWeekdayLabels={WEEKDAYS}
          labels={LABELS}
          showTotalCount={false}
          tooltips={TOOLTIPS}
        />
      </div>
      <p className="visually-hidden">
        {calendar.total === 0
          ? "No commits in the last year."
          : `${calendar.total} commits on ${calendar.activeDays} days in the last year; the busiest day had ${calendar.busiest}.`}
      </p>
    </div>
  );
}

import { useNow } from "../../hooks/useNow";
import { lastRefreshed, type RefreshTimes } from "./footerModel";

/** When the app's data was last refreshed: the oldest part, with every part in the tooltip. */
export function FooterLastRefreshed({ times, running }: { times: RefreshTimes; running: boolean }) {
  const now = useNow([times.projects, times.usage, times.news, running]);
  const { label, title } = lastRefreshed(times, running, now);
  return <span className="shell-footer-cell shell-footer-refreshed label" title={title} aria-live="polite">{label}</span>;
}

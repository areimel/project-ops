import { useMemo } from "react";
import { NewsStrip, type NewsStripItem } from "../components/common/NewsStrip";
import { useFeature } from "../hooks/useFeatures";
import { useAttempt } from "../hooks/useAttempt";
import { useNewsFeed } from "../hooks/useNews";
import { useNow } from "../hooks/useNow";
import { useSetting } from "../hooks/useSettings";
import { openNewsSection } from "../apps/resources/news/openNews";
import { stripItems, stripLead, type StripLead } from "../apps/resources/news/newsModel";
import { useShell } from "./ShellContext";

export interface NewsStripModel { items: NewsStripItem[]; lead: StripLead }

/** What the strip shows, or null when it is off or has nothing to show (the shell then reserves no row for it). */
export function useNewsStripModel(): NewsStripModel | null {
  const [stripOn] = useSetting("newsStrip");
  const newsOn = useFeature("news");
  const on = stripOn && newsOn;
  const { feed } = useNewsFeed();
  const now = useNow([feed.items]);
  return useMemo(() => {
    if (!on) return null;
    const items = stripItems(feed.items, now);
    return items.length > 0 ? { items, lead: stripLead(feed.items) } : null;
  }, [on, feed.items, now]);
}

/** The shell's news strip: an item opens in the browser (a failure toasts), the lead block opens the News section. */
export function ShellNewsStrip({ model }: { model: NewsStripModel }) {
  const { navigate } = useShell();
  const { open } = useNewsFeed();
  const attempt = useAttempt();
  return (
    <NewsStrip items={model.items} lead={model.lead} leadIcon={model.lead.icon} ariaLabel="News"
      onOpen={(id) => void attempt(() => open(id))} onLead={() => openNewsSection(navigate)} />
  );
}

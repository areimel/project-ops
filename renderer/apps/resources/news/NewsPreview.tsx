import { Button } from "../../../components/common/Button";
import { MosaicCell } from "../../../components/common/Mosaic";
import { useNewsAssessments } from "../../../hooks/useAiNews";
import { useAttempt } from "../../../hooks/useAttempt";
import { useFeature } from "../../../hooks/useFeatures";
import { useNewsFeed } from "../../../hooks/useNews";
import { useNow } from "../../../hooks/useNow";
import { PanelHint, type PanelSpan } from "../../dashboard/PanelParts";
import "../../dashboard/panels.css";
import { byImportance } from "./aiNewsModel";
import { moreCount, orderNews, PREVIEW_CAP, previewItems } from "./newsModel";
import { NewsItemRow } from "./NewsItemRow";
import "./news.css";

/** The dashboard's News cell: the five most pressing items, "+N more" and a way into the full list. */
export function NewsPreview({ span, narrowSpan, onOpenNews }: PanelSpan & { onOpenNews(): void }) {
  const { feed, status, error, open, reload } = useNewsFeed();
  const attempt = useAttempt();
  const now = useNow([feed]);
  // Without scores (the agent off) every item is unscored and the order is the plain one.
  const scores = useNewsAssessments(useFeature("ai-news"));
  const shown = scores.size > 0 ? byImportance(orderNews(feed.items), scores).slice(0, PREVIEW_CAP) : previewItems(feed.items);
  const more = moreCount(feed.items);
  return (
    <MosaicCell label="News" span={span} narrowSpan={narrowSpan}
      end={<Button variant="quiet" onClick={onOpenNews}>Open news</Button>}>
      {status === "error" ? (
        <PanelHint>News could not be loaded: {error} <Button variant="link" onClick={() => void reload()}>Try again</Button></PanelHint>
      ) : shown.length === 0 ? (
        status === "ready" ? <PanelHint>No news yet. Choose sources on the Resources screen.</PanelHint> : null
      ) : (
        <>
          <ul className="resources-news-list" aria-label="News">
            {shown.map((i) => <NewsItemRow key={i.id} item={i} now={now} seenAt={feed.seenAt} compact assessment={scores.get(i.id)} onOpen={(id) => void attempt(() => open(id))} />)}
          </ul>
          {more > 0 && <PanelHint>+{more} more</PanelHint>}
        </>
      )}
    </MosaicCell>
  );
}

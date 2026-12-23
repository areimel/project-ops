import type { NewsAssessment } from "../../../../shared/ai/newsAgent";
import type { NewsItemView } from "../../../../shared/news/items";
import { Button } from "../../../components/common/Button";
import { Icon } from "../../../components/common/Icon";
import { Badge } from "../../../components/common/Badge";
import { cx } from "../../../utils/cx";
import { stamp } from "../../../utils/format";
import { rowText } from "./aiNewsModel";
import { ImportanceBadge } from "./ImportanceBadge";
import { isNew, kindIcon, kindTone, relativeTime } from "./newsModel";
import { kindLabel } from "./newsSectionModel";

interface Props {
  item: NewsItemView;
  now: number;
  seenAt: number | null;
  /** The dashboard's form: no summary excerpt. */
  compact?: boolean;
  /** The agent's verdict, when the item was scored. */
  assessment?: NewsAssessment;
  /** A scoring run is on and this item has no verdict yet. */
  scoring?: boolean;
  onOpen(id: string): void;
  /** Offered for an item with a link while the AI News Agent is on. */
  onResearch?(item: NewsItemView): void;
}

/** One news item as a log line: kind, title, source and time, a "new" mark and (full form) a two-line excerpt. */
export function NewsItemRow({ item, now, seenAt, compact, assessment, scoring, onOpen, onResearch }: Props) {
  const tone = kindTone(item);
  const fresh = isNew(item, seenAt);
  const summary = rowText(item, assessment);
  return (
    <li className={cx("resources-news-row", `tone-${tone}`, compact && "is-compact", tone === "muted" && "is-quiet")}>
      <div className="resources-news-marks">
        <span className="resources-news-kind"><Icon name={kindIcon(item.kind)} size={12} /><Badge variant="outline">{kindLabel(item)}</Badge></span>
        {assessment && <ImportanceBadge assessment={assessment} />}
      </div>
      <div className="resources-news-main">
        <div className="resources-news-line">
          {item.hasLink
            ? <button type="button" className="resources-news-title" title={item.title} onClick={() => onOpen(item.id)}>{item.title}</button>
            : <span className="resources-news-title is-plain" title={item.title}>{item.title}</span>}
          {fresh && <span className="resources-news-new">New</span>}
        </div>
        <div className="resources-news-meta">
          <span className="resources-news-source">{item.sourceName}</span>
          <time dateTime={new Date(item.publishedAt).toISOString()} title={stamp(item.publishedAt)}>{relativeTime(item.publishedAt, now)}</time>
          {scoring && <span>Scoring…</span>}
          {onResearch && item.hasLink && (
            <span><Button variant="link" className="resources-news-research-btn" aria-label={`Research: ${item.title}`} onClick={() => onResearch(item)}>Research</Button></span>
          )}
        </div>
        {!compact && summary.text !== "" && (
          <p className={cx("resources-news-summary", assessment && "is-agent")} title={summary.original ? `From the feed: ${summary.original}` : undefined}>{summary.text}</p>
        )}
      </div>
    </li>
  );
}

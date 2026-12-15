import type { NewsItemView } from "../../../../shared/news/items";
import { Icon } from "../../../components/common/Icon";
import { Badge } from "../../../components/common/Badge";
import { cx } from "../../../utils/cx";
import { stamp } from "../../../utils/format";
import { isNew, kindIcon, kindTone, relativeTime } from "./newsModel";
import { kindLabel } from "./newsSectionModel";

interface Props {
  item: NewsItemView;
  now: number;
  seenAt: number | null;
  /** The dashboard's form: no summary excerpt. */
  compact?: boolean;
  onOpen(id: string): void;
}

/** One news item as a log line: kind, title, source and time, a "new" mark and (full form) a two-line excerpt. */
export function NewsItemRow({ item, now, seenAt, compact, onOpen }: Props) {
  const tone = kindTone(item);
  const fresh = isNew(item, seenAt);
  return (
    <li className={cx("resources-news-row", `tone-${tone}`, compact && "is-compact", tone === "muted" && "is-quiet")}>
      <span className="resources-news-kind"><Icon name={kindIcon(item.kind)} size={12} /><Badge variant="outline">{kindLabel(item)}</Badge></span>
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
        </div>
        {!compact && item.summary !== "" && <p className="resources-news-summary">{item.summary}</p>}
      </div>
    </li>
  );
}

import type { NewsAssessment } from "../../../../shared/ai/newsAgent";
import { Badge } from "../../../components/common/Badge";
import { badgeTitle, IMPORTANCE_LABELS, importanceTone } from "./aiNewsModel";
import "./aiNews.css";

/** How pressing the agent found an item. The reason and the score are its tooltip (and read out with it). */
export function ImportanceBadge({ assessment }: { assessment: NewsAssessment }) {
  const title = badgeTitle(assessment);
  return (
    <span className={`resources-news-importance is-${assessment.importance} tone-${importanceTone(assessment.importance)}`} title={title}>
      <Badge>{IMPORTANCE_LABELS[assessment.importance]}</Badge>
      <span className="visually-hidden">{title}</span>
    </span>
  );
}

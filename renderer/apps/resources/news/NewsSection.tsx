import { lazy, Suspense, useMemo, useRef, useState, type ReactNode } from "react";
import type { NewsItemView } from "../../../../shared/news/items";
import { Button } from "../../../components/common/Button";
import { Dropdown } from "../../../components/common/Dropdown";
import { EmptyState } from "../../../components/common/EmptyState";
import { MosaicCell } from "../../../components/common/Mosaic";
import { Segmented } from "../../../components/common/Segmented";
import { Spinner } from "../../../components/common/Spinner";
import { useNewsAgentState, useNewsAssessments } from "../../../hooks/useAiNews";
import { useAttempt } from "../../../hooks/useAttempt";
import { useFeature } from "../../../hooks/useFeatures";
import { useNewsFeed, useNewsRefreshState, useNewsSources } from "../../../hooks/useNews";
import { useNow } from "../../../hooks/useNow";
import {
  EMPTY_NEWS_FILTERS, filterNews, kindOptions, newCount, newsFiltersActive, orderNews, sourceOptions, type NewsFilters,
} from "./newsModel";
import { AiNewsNotices, AiNewsRunning } from "./AiNewsStatus";
import { forYou, noiseLabel } from "./aiNewsModel";
import { NewsItemRow } from "./NewsItemRow";
import { NewsReportPanel } from "./NewsReportPanel";
import type { ResearchTarget } from "./NewsResearchDialog";
import { canRefreshNews, capRows, errorLine, newLabel, newsBody, refreshLabel } from "./newsSectionModel";
import { NEWS_SECTION_ID } from "./openNews";
import { useNewsVisit } from "./useNewsVisit";
import "./news.css";

// Loaded on first use: it brings the chat's markdown renderer and Tailwind with it.
const NewsResearchDialog = lazy(() => import("./NewsResearchDialog").then((m) => ({ default: m.NewsResearchDialog })));

interface Props { onOpenSources(): void }

const VIEWS: { value: "for-you" | "all"; label: string }[] = [{ value: "for-you", label: "For you" }, { value: "all", label: "All" }];

const toTarget = (i: NewsItemView): ResearchTarget => ({ itemId: i.id, title: i.title, sourceName: i.sourceName, publishedAt: i.publishedAt });

/** The full news list under the usage panels: filters, the items as log lines, and the way into the sources. */
export function NewsSection({ onOpenSources }: Props) {
  const { sources, status: sourcesStatus, error: sourcesError, reload: reloadSources } = useNewsSources();
  const { feed, status, error, reload, refresh, open, markSeen } = useNewsFeed();
  const { running, lastRunAt } = useNewsRefreshState();
  const attempt = useAttempt();
  const now = useNow([feed, lastRunAt]);
  const [filters, setFilters] = useState<NewsFilters>(EMPTY_NEWS_FILTERS);
  const [showAll, setShowAll] = useState(false);
  const anchor = useRef<HTMLDivElement>(null);
  const ai = useFeature("ai-news");
  const scores = useNewsAssessments(ai);
  const { triageRunning } = useNewsAgentState(ai);
  const [view, setView] = useState<"for-you" | "all">("for-you");
  const [research, setResearch] = useState<ResearchTarget | null>(null);

  const ordered = useMemo(() => orderNews(filterNews(feed.items, filters)), [feed.items, filters]);
  const picked = useMemo(
    () => (ai && view === "for-you" ? forYou(ordered, scores) : { shown: ordered, hiddenNoise: 0 }),
    [ai, view, ordered, scores],
  );
  const { shown, hidden } = capRows(picked.shown, showAll);
  const fresh = newCount(feed.items, feed.seenAt);
  const body = newsBody(sources, feed.items.length, ordered.length, filters);
  const problem = errorLine(sources);
  const failed = status === "error" || sourcesStatus === "error";
  const loading = !failed && (status === "loading" || sourcesStatus === "loading");

  useNewsVisit(anchor, fresh, () => void markSeen().catch(() => undefined));

  const retry = () => { void reload(); void reloadSources(); };
  const doRefresh = () => void attempt(() => refresh(null), "News refreshed");
  const openItem = (id: string) => void attempt(() => open(id));

  let content: ReactNode;
  if (failed) {
    content = <p className="hint resources-hint">The news could not be loaded: {error ?? sourcesError} <Button variant="link" onClick={retry}>Try again</Button></p>;
  } else if (loading) {
    content = null;
  } else if (body === "no-sources") {
    content = (
      <EmptyState icon="rss" title="No news sources yet"
        body="Follow the status pages and release feeds of the services your projects depend on. An outage, a maintenance window or a new version shows here and in the strip at the top."
        action={<Button variant="primary" onClick={onOpenSources}>Choose sources</Button>} />
    );
  } else if (body === "all-off") {
    content = <p className="hint resources-hint">Every news source is switched off. Turn one on in Sources.</p>;
  } else if (body === "waiting") {
    content = <p className="hint resources-hint">{running ? "Reading your sources." : "Nothing has arrived yet. Refresh to read your sources now."}</p>;
  } else if (body === "no-match") {
    content = <p className="hint resources-hint">No news matches these filters.</p>;
  } else {
    content = (
      <>
        {shown.length > 0 ? (
          <ul className="resources-news-list" aria-label="News items">
            {shown.map((i) => (
              <NewsItemRow key={i.id} item={i} now={now} seenAt={feed.seenAt} onOpen={openItem}
                assessment={scores.get(i.id)} scoring={ai && triageRunning && !scores.has(i.id)}
                onResearch={ai ? (item) => setResearch(toTarget(item)) : undefined} />
            ))}
          </ul>
        ) : <p className="hint resources-hint">Nothing here is for you right now.</p>}
        {hidden > 0 && <Button variant="quiet" className="resources-news-more" onClick={() => setShowAll(true)}>Show all {picked.shown.length}</Button>}
        {picked.hiddenNoise > 0 && (
          <p className="hint resources-news-noise">{noiseLabel(picked.hiddenNoise)}. <Button variant="link" onClick={() => setView("all")}>Show all</Button></p>
        )}
      </>
    );
  }

  const hasSources = sources.length > 0;
  return (
    <MosaicCell label="News" className="resources-news"
      end={failed ? undefined : (
        <>
          {ai && <AiNewsRunning />}
          {fresh > 0 && <span className="resources-count resources-news-count">{newLabel(fresh)}</span>}
          {hasSources && (
            <Button variant="quiet" icon="reload" disabled={!canRefreshNews(sources, running)} onClick={doRefresh}>
              {running ? "Refreshing" : "Refresh"}
            </Button>
          )}
          {running && <Spinner label="Refreshing news" />}
          {hasSources && <Button variant="quiet" onClick={onOpenSources}>Sources</Button>}
        </>
      )}>
      <div id={NEWS_SECTION_ID} ref={anchor} className="resources-news-body">
        {problem !== "" && <p className="resources-news-problem"><Button variant="link" onClick={onOpenSources}>{problem}</Button></p>}
        {ai && <AiNewsNotices />}
        {ai && !failed && !loading && hasSources && (
          <NewsReportPanel now={now} onOpen={openItem} onResearch={(itemId, entry) => {
            const item = feed.items.find((i) => i.id === itemId);
            setResearch(item ? toTarget(item) : { itemId, title: entry.headline, sourceName: entry.sourceName, publishedAt: null });
          }} />
        )}
        {!failed && !loading && hasSources && (feed.items.length > 0 || newsFiltersActive(filters)) && (
          <div className="resources-news-controls">
            {ai && <Segmented label="Show" options={VIEWS} value={view} onChange={(v) => { setShowAll(false); setView(v); }} />}
            <Dropdown label="Kind" options={kindOptions()} selected={filters.kind} buttonText={kindOptions().find((o) => o.value === filters.kind)?.label}
              onSelect={(kind) => { setShowAll(false); setFilters((f) => ({ ...f, kind })); }} />
            <Dropdown label="Source" options={sourceOptions(sources)} selected={filters.sourceId}
              buttonText={sourceOptions(sources).find((o) => o.value === filters.sourceId)?.label ?? "All sources"}
              onSelect={(sourceId) => { setShowAll(false); setFilters((f) => ({ ...f, sourceId })); }} />
            {newsFiltersActive(filters) && <Button variant="link" onClick={() => { setShowAll(false); setFilters(EMPTY_NEWS_FILTERS); }}>Clear filters</Button>}
            <span className="hint resources-news-refreshed">{refreshLabel(lastRunAt, now)}</span>
          </div>
        )}
        {content}
      </div>
      {ai && research && (
        <Suspense fallback={null}>
          <NewsResearchDialog key={research.itemId} target={research} onOpen={openItem} onClose={() => setResearch(null)} />
        </Suspense>
      )}
    </MosaicCell>
  );
}

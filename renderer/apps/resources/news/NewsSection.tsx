import { useMemo, useRef, useState, type ReactNode } from "react";
import { Button } from "../../../components/common/Button";
import { Dropdown } from "../../../components/common/Dropdown";
import { EmptyState } from "../../../components/common/EmptyState";
import { MosaicCell } from "../../../components/common/Mosaic";
import { Spinner } from "../../../components/common/Spinner";
import { useAttempt } from "../../../hooks/useAttempt";
import { useNewsFeed, useNewsRefreshState, useNewsSources } from "../../../hooks/useNews";
import { useNow } from "../../../hooks/useNow";
import {
  EMPTY_NEWS_FILTERS, filterNews, kindOptions, newCount, newsFiltersActive, orderNews, sourceOptions, type NewsFilters,
} from "./newsModel";
import { NewsItemRow } from "./NewsItemRow";
import { canRefreshNews, capRows, errorLine, newLabel, newsBody, refreshLabel } from "./newsSectionModel";
import { NEWS_SECTION_ID } from "./openNews";
import { useNewsVisit } from "./useNewsVisit";
import "./news.css";

interface Props { onOpenSources(): void }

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

  const ordered = useMemo(() => orderNews(filterNews(feed.items, filters)), [feed.items, filters]);
  const { shown, hidden } = capRows(ordered, showAll);
  const fresh = newCount(feed.items, feed.seenAt);
  const body = newsBody(sources, feed.items.length, ordered.length, filters);
  const problem = errorLine(sources);
  const failed = status === "error" || sourcesStatus === "error";
  const loading = !failed && (status === "loading" || sourcesStatus === "loading");

  useNewsVisit(anchor, fresh, () => void markSeen().catch(() => undefined));

  const retry = () => { void reload(); void reloadSources(); };
  const doRefresh = () => void attempt(() => refresh(null), "News refreshed");

  let content: ReactNode;
  if (failed) {
    content = <p className="hint resources-hint">The news could not be loaded: {error ?? sourcesError} <Button variant="link" onClick={retry}>Try again</Button></p>;
  } else if (loading) {
    content = null;
  } else if (body === "no-sources") {
    content = (
      <EmptyState icon="speed-medium" title="No news sources yet"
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
        <ul className="resources-news-list" aria-label="News items">
          {shown.map((i) => <NewsItemRow key={i.id} item={i} now={now} seenAt={feed.seenAt} onOpen={(id) => void attempt(() => open(id))} />)}
        </ul>
        {hidden > 0 && <Button variant="quiet" className="resources-news-more" onClick={() => setShowAll(true)}>Show all {ordered.length}</Button>}
      </>
    );
  }

  const hasSources = sources.length > 0;
  return (
    <MosaicCell label="News" className="resources-news"
      end={failed ? undefined : (
        <>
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
        {!failed && !loading && hasSources && (feed.items.length > 0 || newsFiltersActive(filters)) && (
          <div className="resources-news-controls">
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
    </MosaicCell>
  );
}

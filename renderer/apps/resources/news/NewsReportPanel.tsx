import { useState } from "react";
import type { NewsReport, NewsReportEntry } from "../../../../shared/ai/newsAgent";
import { Button } from "../../../components/common/Button";
import { Card, CardBody, CardFooter, CardHeader } from "../../../components/common/Card";
import { SectionHead } from "../../../components/common/SectionHead";
import { Spinner } from "../../../components/common/Spinner";
import { aiNewsApi, useNewsAgentState, useNewsReport } from "../../../hooks/useAiNews";
import { useAttempt } from "../../../hooks/useAttempt";
import { useSetting } from "../../../hooks/useSettings";
import { cx } from "../../../utils/cx";
import { emptyReportText, isFallbackReport, isUrgentSection, reportDayLabel, reportExpanded, reportFooter } from "./aiNewsModel";
import "./aiNews.css";

interface Actions {
  onOpen(itemId: string): void;
  onResearch(itemId: string, entry: NewsReportEntry): void;
}

function Entry({ entry, onOpen, onResearch }: Actions & { entry: NewsReportEntry }) {
  const { itemId, headline, summary, sourceName, hasLink } = entry;
  return (
    <li className="resources-news-report-entry">
      <div className="resources-news-report-line">
        {itemId && hasLink
          ? <button type="button" className="resources-news-report-headline" onClick={() => onOpen(itemId)}>{headline}</button>
          : <span className="resources-news-report-headline">{headline}</span>}
      </div>
      {summary !== "" && <p className="resources-news-report-summary">{summary}</p>}
      <div className="resources-news-meta">
        <span>{sourceName}</span>
        {itemId && (
          <span><Button variant="link" className="resources-news-research-btn" aria-label={`Research: ${headline}`} onClick={() => onResearch(itemId, entry)}>Research</Button></span>
        )}
      </div>
    </li>
  );
}

function ReportText({ report, ...actions }: Actions & { report: NewsReport }) {
  return (
    <>
      {report.overview !== "" && (
        <div className="resources-news-report-row">
          <p className="resources-news-report-lead">{report.overview}</p>
        </div>
      )}
      {report.sections.map((s) => (
        <section key={s.title} className={cx("resources-news-report-row", "resources-news-report-section", isUrgentSection(s.title) && "is-urgent tone-danger")}>
          <SectionHead level={3} title={s.title} />
          <ul className="resources-news-report-list">
            {s.entries.map((e, n) => <Entry key={`${e.itemId ?? "gone"}-${n}`} entry={e} {...actions} />)}
          </ul>
        </section>
      ))}
    </>
  );
}

/** The agent's daily report, at the top of the News section. */
export function NewsReportPanel({ now, ...actions }: Actions & { now: number }) {
  const { report, status, error } = useNewsReport(true);
  const { reportRunning } = useNewsAgentState(true);
  const [hour] = useSetting("aiNewsReportHour");
  const attempt = useAttempt();
  const [choice, setChoice] = useState<{ day: string; open: boolean } | null>(null);
  const write = () => void attempt(aiNewsApi.reportRun);

  if (status === "loading") return null;
  if (status === "error") {
    return <p className="resources-news-failure">The daily report could not be loaded: {error} <Button variant="link" onClick={() => void aiNewsApi.reloadReport()}>Try again</Button></p>;
  }
  const writing = reportRunning && <Spinner label="Writing the report" />;
  if (!report) {
    return (
      <Card as="section" className="resources-news-report" aria-label="Daily report">
        <CardHeader start="Daily report" />
        <CardBody className="resources-news-report-empty">
          <p className="hint">{reportRunning ? "Writing the report…" : emptyReportText(hour)}</p>
          {writing}
          <Button variant="quiet" disabled={reportRunning} onClick={write}>Write one now</Button>
        </CardBody>
      </Card>
    );
  }
  const open = reportExpanded(report.day, choice, now);
  const fallback = isFallbackReport(report);
  return (
    <Card as="section" className="resources-news-report" aria-label="Daily report">
      <CardHeader start={<>Daily report <span className="resources-news-report-day">{reportDayLabel(report.day)}</span></>}
        end={<Button variant="link" icon={open ? "chevron-up" : "chevron-down"} aria-expanded={open} onClick={() => setChoice({ day: report.day, open: !open })}>{open ? "Collapse" : "Read"}</Button>} />
      {open && (
        <>
          <CardBody className="resources-news-report-body"><ReportText report={report} {...actions} /></CardBody>
          <CardFooter className="resources-news-report-foot">
            <span>{reportFooter(report)}</span>
            {fallback && <span className="resources-news-report-fallback">Written without a model</span>}
            <span className="resources-news-report-actions">
              {writing}
              <Button variant="quiet" icon="reload" disabled={reportRunning} onClick={write}>{fallback ? "Try again" : "Write again"}</Button>
            </span>
          </CardFooter>
        </>
      )}
    </Card>
  );
}

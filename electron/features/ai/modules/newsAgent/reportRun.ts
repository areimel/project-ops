// The daily report: written by the schedule once its hour has come, and again on demand. One run at a time. Triage
// goes first, so the report sees fresh scores. A failed model call gives a report written without one.
import { type NewsReport } from "../../../../../shared/ai/newsAgent";
import { localDayKey } from "../../../../../shared/projects/record";
import { isSuperseded, supersededError } from "../../../../../shared/superseded";
import { emit } from "../../../../ipc/handle";
import { latestReport, listAssessments, reportForDay, saveReport } from "../../../../store/newsAgentStore";
import { getSettings } from "../../../../store/settings";
import { log } from "../../../logger";
import { feed } from "../../../news/newsFeed";
import { objectWith } from "../../aiRun";
import { errorText, gatherContext, jobFor, withFakeAnswer } from "./agentModel";
import { singleFlight } from "./agentRunCore";
import { agentOn, setAgentState, startRun, type Run } from "./agentState";
import { fakeReport } from "./fakeAnswers";
import { buildReport, emptyReport, fallbackReport, pickForReport, REPORT_MAX_WINDOW_DAYS } from "./reportCore";
import { reportPrompt } from "./reportPrompt";
import { reportSchema } from "./schemas";
import { runTriage } from "./triageRun";

const DAY_MS = 86_400_000;
const flight = singleFlight<string | null>();
let failedAt: number | null = null;   // the last run that stored no model report, for the schedule's back-off

export const reportNow = (): NewsReport | null => (agentOn() ? latestReport() : null);
export const pushReport = (): void => emit("ai:news-report-changed", reportNow());
export const reportFailedAt = (): number | null => failedAt;

export function resetReport(): void {
  flight.reset();
  failedAt = null;
}

/** Writes today's report. Resolves to null, or to what went wrong; rejects only as superseded. */
export function runReport(): Promise<string | null> {
  return flight.run(() => write(startRun()));
}

/** The newest report of an earlier day that the window can reach. */
function earlierReport(now: number): NewsReport | null {
  for (let back = 1; back <= REPORT_MAX_WINDOW_DAYS; back++) {
    const found = reportForDay(localDayKey(now - back * DAY_MS));
    if (found) return found;
  }
  return null;
}

async function write(run: Run): Promise<string | null> {
  setAgentState({ reportRunning: true });
  let error: string | null = null;
  try {
    // Joins a running triage; with nothing to score it makes no call. Its own failure does not stop the report.
    if (getSettings().aiNewsTriage) await runTriage().catch((e) => { if (!isSuperseded(e)) throw e; });
    run.check();
    const job = await jobFor("news-report");
    run.check();
    const now = Date.now();
    const day = localDayKey(now);
    const { context, tracked } = gatherContext();
    const picked = pickForReport(feed().items, listAssessments(), tracked, earlierReport(now), now);
    const meta = { day, now, model: job.model };
    let report: NewsReport;
    if (picked.items.length === 0) {
      report = emptyReport(meta, picked.counts.noise);
    } else {
      const { system, prompt } = reportPrompt(context, picked, now);
      try {
        const result = await objectWith(job.target, {
          system, prompt: withFakeAnswer(prompt, () => fakeReport(picked)), schema: reportSchema, signal: run.signal,
        });
        run.check();
        report = buildReport(result, picked, meta);
      } catch (e) {
        run.check();
        if (isSuperseded(e)) throw e;
        error = errorText(e);
        // A report a model wrote today is better than one without: it stays.
        if (reportForDay(day)?.model) throw e;
        report = fallbackReport(picked, meta, error);
      }
    }
    saveReport(report);
    failedAt = null;
    pushReport();
    log.info("ai-news", `Report: ${report.itemCount} items, ${report.model ? "written by" : "without"} a model (${job.host}).`);
  } catch (e) {
    if (!run.current() || isSuperseded(e)) throw supersededError();
    error = errorText(e);
    failedAt = Date.now();
    log.warn("ai-news", "The report could not be written.");
  }
  run.check();
  setAgentState({ reportRunning: false, reportError: error });
  return error;
}

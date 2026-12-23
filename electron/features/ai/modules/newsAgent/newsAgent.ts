// The AI News Agent: what electron/ipc/aiNews.ts calls, the hook after each news refresh and the report's schedule.
// Everything is idle while the `ai-news` feature is off; what is stored stays.
import { type NewsAgentState } from "../../../../../shared/ai/newsAgent";
import { localDayKey } from "../../../../../shared/projects/record";
import { isSuperseded } from "../../../../../shared/superseded";
import { isDbNewer } from "../../../../store/db";
import { reportForDay } from "../../../../store/newsAgentStore";
import { getSettings, onSettingsChanged } from "../../../../store/settings";
import { log } from "../../../logger";
import { AiError } from "../../aiCore";
import { onRefreshFinished, refreshState } from "../../../news/newsRun";
import { mayAutoReport, REPORT_CHECK_MS, REPORT_FIRST_DELAY_MS } from "./agentRunCore";
import { agentOn, agentState, assertWritable, endGeneration, setAgentState } from "./agentState";
import { reportDue } from "./reportCore";
import { pushReport, reportFailedAt, resetReport, runReport } from "./reportRun";
import { resetResearch } from "./researchRun";
import { pushAssessments, resetTriage, runTriage } from "./triageRun";

export { reportNow } from "./reportRun";
export { research, sourcesFor } from "./researchRun";
export { assessmentsNow } from "./triageRun";
export const state = (): NewsAgentState => agentState();

/** A run nobody waits for: its error is in the state; anything else is logged. */
function quietly(run: Promise<unknown>): void {
  run.catch((e) => { if (!isSuperseded(e)) log.warn("ai-news", "A run failed.", e instanceof Error ? e.name : "error"); });
}

/** The owner asked: the failure is theirs to read. */
async function asked(run: Promise<string | null>): Promise<void> {
  const problem = await run;
  if (problem) throw new AiError(problem);   // it can quote the provider: handle.ts does not log an AiError's text
}

export async function triageNow(): Promise<void> {
  assertWritable();
  await asked(runTriage(true));
}

export async function reportRunNow(): Promise<void> {
  assertWritable();
  await asked(runReport());
}

function afterRefresh(): void {
  if (!agentOn() || isDbNewer()) return;
  pushAssessments();   // items and their states may have changed even when nothing is left to score
  if (getSettings().aiNewsTriage) quietly(runTriage());
}

function tick(): void {
  try {
    const now = Date.now();
    if (!agentOn() || isDbNewer() || refreshState().running || !mayAutoReport(now, reportFailedAt())) return;
    if (!reportDue(now, getSettings().aiNewsReportHour, reportForDay(localDayKey(now))?.day ?? null)) return;
    quietly(runReport());
  } catch (e) {
    log.warn("ai-news", "The report schedule could not check.", e instanceof Error ? e.message : String(e));
  }
}

/** Supersedes every run (import, reset, feature off): what it has not written yet is never written. */
export function invalidateNewsAgent(): void {
  endGeneration();
  resetTriage();
  resetReport();
  resetResearch();
}

/** Tells the page what there is now (after an import, a reset or the feature switch). */
export function pushNewsAgent(): void {
  setAgentState({});
  pushAssessments();
  pushReport();
}

let firstTimer: ReturnType<typeof setTimeout> | null = null;
let tickTimer: ReturnType<typeof setInterval> | null = null;
let unsubscribe: (() => void)[] = [];

export function initNewsAgent(): void {
  if (firstTimer || tickTimer) return;
  let on = agentOn();
  unsubscribe = [
    onRefreshFinished(afterRefresh),
    onSettingsChanged(() => {
      const next = agentOn();
      if (next === on) return;
      on = next;
      if (!next) invalidateNewsAgent();
      pushNewsAgent();
    }),
  ];
  firstTimer = setTimeout(() => {
    tick();
    tickTimer = setInterval(tick, REPORT_CHECK_MS);
    tickTimer.unref();
  }, REPORT_FIRST_DELAY_MS);
  firstTimer.unref();
}

/** Stops the timers and any run. Called from the real shutdown path. */
export function shutdownNewsAgent(): void {
  if (firstTimer) clearTimeout(firstTimer);
  if (tickTimer) clearInterval(tickTimer);
  firstTimer = tickTimer = null;
  for (const off of unsubscribe) off();
  unsubscribe = [];
  endGeneration();
}

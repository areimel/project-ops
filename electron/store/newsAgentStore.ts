// The news agent's stored results over the app database (SQL in newsAgentStoreCore.ts). Main only, never exported.
// On a newer database reads are empty and writes are skipped.
import type { NewsAssessment, NewsReport } from "../../shared/ai/newsAgent";
import { getDb, isDbNewer } from "./db";
import {
  assessedIdsIn, clearNewsAgentIn, latestReportIn, listAssessmentsIn, reportForDayIn, saveAssessmentsIn, saveReportIn,
} from "./newsAgentStoreCore";

export const listAssessments = (): NewsAssessment[] => (isDbNewer() ? [] : listAssessmentsIn(getDb()));
export const assessedIds = (): Set<string> => (isDbNewer() ? new Set() : assessedIdsIn(getDb()));
export const latestReport = (): NewsReport | null => (isDbNewer() ? null : latestReportIn(getDb()));
export const reportForDay = (day: string): NewsReport | null => (isDbNewer() ? null : reportForDayIn(getDb(), day));

export function saveAssessments(list: readonly NewsAssessment[]): void {
  if (isDbNewer()) return;
  saveAssessmentsIn(getDb(), list);
}

export function saveReport(report: NewsReport): void {
  if (isDbNewer()) return;
  saveReportIn(getDb(), report);
}

export function clearNewsAgent(): void {
  if (isDbNewer()) return;
  clearNewsAgentIn(getDb());
}

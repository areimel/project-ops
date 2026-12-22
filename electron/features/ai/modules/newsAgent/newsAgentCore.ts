// The news agent's pure core, in one place: no electron, no I/O, no model calls. The runner imports from here,
// from prompts.ts and from schemas.ts.
export { buildOwnerContext, isTrackedSource, trackedNames, type OwnerContextInput } from "./ownerContext";
export {
  LOW_RELEVANCE, TRIAGE_MAX_AGE_DAYS, applyTriageRules, parseTriage, pickForTriage, triageBatches,
} from "./triageCore";
export {
  REPORT_MAX_WINDOW_DAYS, REPORT_SECTIONS, REPORT_WINDOW_HOURS, buildReport, emptyReport, fallbackReport, pickForReport,
  reportDue, sectionFor, type ReportMeta, type ReportPick, type ReportSectionTitle, type ReportSelection,
} from "./reportCore";
export {
  RELATED_MAX, clipArticle, pickRelated, researchSources, titleSimilarity, type Article, type ResearchSource,
} from "./researchCore";

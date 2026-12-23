// The news agent's channels (features/ai/modules/newsAgent). Items are named by their record id; the page sends no
// text and no address. Reads are empty while the feature is off; what costs a model call or writes refuses.
import {
  assessmentsNow, reportNow, reportRunNow, research, sourcesFor, state, triageNow,
} from "../features/ai/modules/newsAgent/newsAgent";
import { handle } from "./handle";
import { v } from "./validate";

export function register(): void {
  handle("ai:news-assessments", v.none, () => assessmentsNow());
  handle("ai:news-triage-run", v.none, () => triageNow());
  handle("ai:news-report", v.none, () => reportNow());
  handle("ai:news-report-run", v.none, () => reportRunNow());
  handle("ai:news-research", v.args(v.aiRequestId, v.recordId), (requestId, itemId) => research(requestId, itemId));
  handle("ai:news-research-sources", v.args(v.recordId), (itemId) => sourcesFor(itemId));
  handle("ai:news-state", v.none, () => state());
}

// What the stand-in model (APP_AI_FAKE) answers: a plausible, deterministic triage and report built from the very
// items asked about, so captures look real. Pure; agentModel.ts decides whether to use it.
import type { NewsImportance } from "../../../../../shared/ai/newsAgent";
import type { NewsItemView } from "../../../../../shared/news/items";
import { sectionFor, type ReportSelection } from "./reportCore";
import type { ReportDraft, TriageResult } from "./schemas";

const MIX: readonly (readonly [NewsImportance, number])[] = [["notable", 75], ["routine", 55], ["routine", 40], ["noise", 10]];

export function fakeTriage(batch: readonly NewsItemView[]): TriageResult {
  return {
    items: batch.map((item, i) => {
      const [importance, relevance] = item.state === "open" && item.kind === "incident" ? ["alert", 95] as const : MIX[i % MIX.length]!;
      return {
        key: i + 1, relevance, importance, reason: `Matches ${item.sourceName}`,
        summary: `${item.sourceName} reports: ${item.title.slice(0, 120)}.`,
      };
    }),
  };
}

export function fakeReport(picked: ReportSelection): ReportDraft {
  const sections = new Map<string, ReportDraft["sections"][number]["entries"]>();
  picked.items.slice(0, 12).forEach((pick, i) => {
    const title = sectionFor(pick);
    sections.set(title, [...(sections.get(title) ?? []), {
      key: i + 1, headline: pick.item.title.slice(0, 100), summary: pick.summary || `From ${pick.item.sourceName}.`,
    }]);
  });
  const first = picked.items[0];
  return {
    overview: first ? `${first.item.sourceName}: ${first.item.title.slice(0, 160)}. ${picked.items.length} items in this report.` : "",
    sections: [...sections].map(([title, entries]) => ({ title, entries })),
  };
}

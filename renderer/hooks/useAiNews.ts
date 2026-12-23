import { useCallback, useEffect, useMemo, useReducer, useRef, useSyncExternalStore } from "react";
import type { NewsAgentState, NewsAssessment, NewsReport, NewsResearchSource } from "../../shared/ai/newsAgent";
import {
  assessmentMap, NO_ASSESSMENTS, type AssessmentMap,
} from "../apps/resources/news/aiNewsModel";
import { IDLE_RESEARCH, researchReducer, type ResearchState } from "../apps/resources/news/researchModel";
import { errorMessage } from "../utils/errorMessage";
import { createPushStore, type PushStore } from "./pushStore";

const assessmentStore = createPushStore<NewsAssessment[]>({
  load: () => window.app.invoke("ai:news-assessments"),
  subscribe: (onPush) => window.app.on("ai:news-assessments-changed", onPush),
  initial: [],
});

const reportStore = createPushStore<NewsReport | null>({
  load: () => window.app.invoke("ai:news-report"),
  subscribe: (onPush) => window.app.on("ai:news-report-changed", onPush),
  initial: null,
});

const IDLE_AGENT: NewsAgentState = { triageRunning: false, reportRunning: false, lastTriageAt: null, lastError: null, lastErrorRun: null };
const stateStore = createPushStore<NewsAgentState>({
  load: () => window.app.invoke("ai:news-state"),
  subscribe: (onPush) => window.app.on("ai:news-state-changed", onPush),
  initial: IDLE_AGENT,
});

const noSubscription = () => () => undefined;

/** With `on` false (the feature is off) the store is left alone: no load, no listener. */
function useGated<T>(store: PushStore<T>, on: boolean) {
  return useSyncExternalStore(on ? store.subscribe : noSubscription, store.getSnapshot);
}

/** The agent's verdicts by item id; empty while off. */
export function useNewsAssessments(on: boolean): AssessmentMap {
  const snap = useGated(assessmentStore, on);
  return useMemo(() => (on ? assessmentMap(snap.value) : NO_ASSESSMENTS), [on, snap.value]);
}

/** The newest daily report. */
export function useNewsReport(on: boolean): { report: NewsReport | null; status: "loading" | "ready" | "error"; error: string | null } {
  const snap = useGated(reportStore, on);
  return { report: on ? snap.value : null, status: snap.status, error: snap.error };
}

export function useNewsAgentState(on: boolean): NewsAgentState {
  const snap = useGated(stateStore, on);
  return on ? snap.value : IDLE_AGENT;
}

export const aiNewsApi = {
  triageRun: (): Promise<void> => window.app.invoke("ai:news-triage-run"),
  reportRun: (): Promise<void> => window.app.invoke("ai:news-report-run"),
  reloadReport: (): Promise<void> => reportStore.reload(),
  research: (requestId: string, itemId: string): Promise<void> => window.app.invoke("ai:news-research", requestId, itemId),
  researchSources: (itemId: string): Promise<NewsResearchSource[]> => window.app.invoke("ai:news-research-sources", itemId),
  stopStream: (requestId: string): Promise<void> => window.app.invoke("ai:stream-stop", requestId),
};

/** One brief for one item. `start` replaces a run in progress; leaving the screen stops it. */
export function useResearch(itemId: string): ResearchState & { start(): void; stop(): void } {
  const [state, dispatch] = useReducer(researchReducer, IDLE_RESEARCH);
  const run = useRef<{ id: string; live: boolean; off(): void } | null>(null);

  /** Ends the current run, telling main only when it has not ended by itself. */
  const end = useCallback(() => {
    const r = run.current;
    if (!r) return;
    run.current = null;
    r.off();
    if (r.live) void aiNewsApi.stopStream(r.id).catch(() => undefined);
  }, []);

  const start = useCallback(() => {
    end();
    const id = crypto.randomUUID();
    let sourced = false;
    const loadSources = () => void aiNewsApi.researchSources(itemId)
      .then((sources) => dispatch({ type: "sources", requestId: id, sources }))
      .catch(() => undefined);
    // Listen before asking: the first chunk may arrive before the invoke resolves.
    const off = window.app.on("ai:stream-event", (event) => {
      if (event.requestId !== id) return;
      dispatch({ type: "event", event });
      const over = event.kind !== "delta";
      if (over && run.current?.id === id) run.current.live = false;
      // Main knows the sources once it has read the article: with the first text, and again at the end.
      if (over || !sourced) { sourced = true; loadSources(); }
    });
    run.current = { id, live: true, off };
    dispatch({ type: "start", requestId: id });
    aiNewsApi.research(id, itemId).catch((e: unknown) => {
      if (run.current?.id === id) run.current.live = false;
      dispatch({ type: "failed", requestId: id, message: errorMessage(e) });
    });
  }, [itemId, end]);

  const stop = useCallback(() => {
    end();
    dispatch({ type: "stop" });
  }, [end]);

  useEffect(() => end, [end]);

  return { ...state, start, stop };
}

// What the runs share: whether the agent is on, the generation an import, a reset, the feature switch or shutdown
// ends (a run from an older one writes nothing), and the state the page is pushed.
import type { NewsAgentState } from "../../../../../shared/ai/newsAgent";
import { isFeatureOn } from "../../../../../shared/features";
import { supersededError } from "../../../../../shared/superseded";
import { emit } from "../../../../ipc/handle";
import { isDbNewer } from "../../../../store/db";
import { listAssessments } from "../../../../store/newsAgentStore";
import { getSettings } from "../../../../store/settings";

export const OFF_TEXT = "The AI news agent is switched off. Turn it on in Settings > Features.";
const NEWER_TEXT = "The data was saved by a newer version of the app, so nothing can be stored.";

export const agentOn = (): boolean => isFeatureOn("ai-news", getSettings().features);

/** Before anything that costs money or writes. */
export function assertOn(): void {
  if (!agentOn()) throw new Error(OFF_TEXT);
}
export function assertWritable(): void {
  assertOn();
  if (isDbNewer()) throw new Error(NEWER_TEXT);
}

let generation = 0;
let controller = new AbortController();

export interface Run {
  signal: AbortSignal;       // aborts with the generation
  current(): boolean;        // still the same generation, and the agent still on
  check(): void;             // throws supersededError() when not; call after every await
}

export function startRun(): Run {
  const gen = generation;
  const current = (): boolean => gen === generation && agentOn();
  return { signal: controller.signal, current, check: () => { if (!current()) throw supersededError(); } };
}

interface Internal {
  triageRunning: boolean;
  reportRunning: boolean;
  lastTriageAt: number | null;    // null until a run in this session; the store says before that
  triageError: string | null;
  reportError: string | null;
}

const fresh = (): Internal => ({ triageRunning: false, reportRunning: false, lastTriageAt: null, triageError: null, reportError: null });
let state = fresh();

export function agentState(): NewsAgentState {
  const { triageRunning, reportRunning, triageError, reportError, lastTriageAt } = state;
  return {
    triageRunning, reportRunning,
    lastTriageAt: lastTriageAt ?? (listAssessments()[0]?.assessedAt ?? null),
    lastError: triageError ?? reportError,
    lastErrorRun: triageError !== null ? "triage" : reportError !== null ? "report" : null,
  };
}

export function setAgentState(patch: Partial<Internal>): void {
  state = { ...state, ...patch };
  emit("ai:news-state-changed", agentState());
}

/** Ends the generation: running calls are aborted and the session's state is forgotten. */
export function endGeneration(): void {
  generation++;
  controller.abort();
  controller = new AbortController();
  state = fresh();
}

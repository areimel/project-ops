// One research brief as it streams in. Pure: no React, no DOM. Every event names its request; anything from
// another (an earlier run) is ignored, and nothing changes a run after its end, error or stop.
import type { NewsResearchSource } from "../../../../shared/ai/newsAgent";
import type { AiStreamEvent } from "../../../../shared/ai/request";

export interface ResearchState {
  requestId: string | null;
  text: string;
  status: "idle" | "loading" | "streaming" | "done" | "error";
  error: string | null;
  /** The owner ended it before the model did. */
  stopped: boolean;
  sources: NewsResearchSource[];
}

export const IDLE_RESEARCH: ResearchState = { requestId: null, text: "", status: "idle", error: null, stopped: false, sources: [] };

export type ResearchAction =
  | { type: "start"; requestId: string }
  | { type: "event"; event: AiStreamEvent }
  | { type: "failed"; requestId: string; message: string }
  | { type: "sources"; requestId: string; sources: NewsResearchSource[] }
  | { type: "stop" };

export const researchRunning = (s: Pick<ResearchState, "status">): boolean => s.status === "loading" || s.status === "streaming";

export function researchReducer(state: ResearchState, action: ResearchAction): ResearchState {
  if (action.type === "start") return { ...IDLE_RESEARCH, requestId: action.requestId, status: "loading" };
  if (action.type === "stop") return researchRunning(state) ? { ...state, status: "done", stopped: true } : state;
  if (action.type === "sources") return action.requestId === state.requestId ? { ...state, sources: action.sources } : state;
  const requestId = action.type === "event" ? action.event.requestId : action.requestId;
  if (requestId !== state.requestId || !researchRunning(state)) return state;
  if (action.type === "failed") return { ...state, status: "error", error: action.message };
  const e = action.event;
  if (e.kind === "delta") return { ...state, status: "streaming", text: state.text + e.text };
  if (e.kind === "error") return { ...state, status: "error", error: e.message };
  return { ...state, status: "done" };
}

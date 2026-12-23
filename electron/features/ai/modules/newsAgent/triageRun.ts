// Triage: scores the items that have no verdict yet, a batch at a time, so the page fills in as they arrive. One run
// at a time; a refresh that ends while one runs gets one more look at the list before the run is over.
import { NEWS_AGENT_LIMITS } from "../../../../../shared/ai/newsAgent";
import { isSuperseded, supersededError } from "../../../../../shared/superseded";
import { emit } from "../../../../ipc/handle";
import { assessedIds, listAssessments, saveAssessments } from "../../../../store/newsAgentStore";
import { getItem } from "../../../../store/newsItems";
import { log } from "../../../logger";
import { feed } from "../../../news/newsFeed";
import { AI_ERROR_TEXT } from "../../aiCore";
import { objectWith } from "../../aiRun";
import { errorText, gatherContext, jobFor, withFakeAnswer, type Job } from "./agentModel";
import { currentAssessments, nextStreak, singleFlight, stopsRun } from "./agentRunCore";
import { agentOn, setAgentState, startRun, type Run } from "./agentState";
import { fakeTriage } from "./fakeAnswers";
import { pickForTriage, parseTriage, triageBatches } from "./triageCore";
import { triagePrompt } from "./triagePrompt";
import { triageSchema } from "./schemas";

/** Ids the model gave no usable verdict for: not asked again this session, or every refresh would pay for them. */
const unusable = new Set<string>();
const flight = singleFlight<string | null>();
let again = false;

export const assessmentsNow = () => (agentOn() ? currentAssessments(listAssessments(), feed().items, gatherContext().tracked) : []);
export const pushAssessments = (): void => emit("ai:news-assessments-changed", assessmentsNow());

/** Resolves to null, or to the owner-readable text of what went wrong. Rejects only as superseded. */
export function runTriage(manual = false): Promise<string | null> {
  if (manual) unusable.clear();
  if (flight.running()) again = true;
  return flight.run(() => triage(startRun()));
}

export function resetTriage(): void {
  flight.reset();
  unusable.clear();
  again = false;
}

async function triage(run: Run): Promise<string | null> {
  const tried = new Set<string>();
  let budget: number = NEWS_AGENT_LIMITS.triagePerRun;
  let job: Job | null = null;
  let streak = 0, asked = 0, scored = 0, failed = 0;
  let error: string | null = null;
  try {
    do {
      again = false;
      const skip = new Set([...assessedIds(), ...unusable, ...tried]);
      const picked = pickForTriage(feed().items, skip, Date.now()).slice(0, budget);
      if (picked.length === 0) break;
      budget -= picked.length;
      setAgentState({ triageRunning: true });
      if (!job) job = await jobFor("news-triage");
      run.check();
      const { context, tracked } = gatherContext();
      for (const batch of triageBatches(picked)) {
        for (const item of batch) tried.add(item.id);
        asked += batch.length;
        const now = Date.now();
        const { system, prompt } = triagePrompt(context, batch, now);
        try {
          const result = await objectWith(job.target, {
            system, prompt: withFakeAnswer(prompt, () => fakeTriage(batch)), schema: triageSchema, signal: run.signal,
          });
          run.check();
          const verdicts = parseTriage(result, batch, tracked, now);
          const answered = new Set(verdicts.map((v) => v.itemId));
          for (const item of batch) if (!answered.has(item.id)) unusable.add(item.id);
          // An item whose state moved while the model was thinking is left for the next run.
          const keep = verdicts.filter((v) => getItem(v.itemId)?.state === batch.find((i) => i.id === v.itemId)?.state);
          saveAssessments(keep);
          scored += keep.length;
          streak = nextStreak(streak, true);
          pushAssessments();
        } catch (e) {
          run.check();
          if (isSuperseded(e)) throw e;
          if (errorText(e) === AI_ERROR_TEXT.object) for (const item of batch) unusable.add(item.id);
          error = errorText(e);
          failed++;
          streak = nextStreak(streak, false);
          setAgentState({ triageError: error });
          if (stopsRun(streak)) break;
        }
      }
    } while (again && budget > 0 && !stopsRun(streak));
  } catch (e) {
    if (!run.current() || isSuperseded(e)) throw supersededError();
    error = errorText(e);
    log.warn("ai-news", "Triage could not run.");
  }
  run.check();
  if (asked > 0) {
    log.info("ai-news", `Triage: ${scored} of ${asked} items scored, ${failed} failed batches (${job?.host ?? "no server"}).`);
  }
  setAgentState({ triageRunning: false, triageError: error, ...(asked > 0 ? { lastTriageAt: Date.now() } : {}) });
  return error;
}

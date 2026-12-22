import { Button } from "../../../components/common/Button";
import { Spinner } from "../../../components/common/Spinner";
import { useAiProfiles } from "../../../hooks/useAi";
import { aiNewsApi, useNewsAgentState, useNewsReport } from "../../../hooks/useAiNews";
import { useAttempt } from "../../../hooks/useAttempt";
import { useShell } from "../../../shell/ShellContext";
import { agentStatus, retryWritesReport } from "./aiNewsModel";
import "./aiNews.css";

/** What the agent is doing now, for the News section's head. */
export function AiNewsRunning() {
  const text = agentStatus(useNewsAgentState(true));
  if (text === "") return null;
  return <span className="resources-news-agent" role="status"><Spinner label={text} /><span aria-hidden="true">{text}</span></span>;
}

/** What stops the agent: no AI profile yet, or its last run's failure. */
export function AiNewsNotices() {
  const { lastError, lastErrorRun, triageRunning, reportRunning } = useNewsAgentState(true);
  const { report } = useNewsReport(true);
  const { profiles, status } = useAiProfiles();
  const { navigate } = useShell();
  const attempt = useAttempt();
  const noProfile = status === "ready" && profiles.length === 0;
  const retry = async () => {
    const writeToo = retryWritesReport(lastErrorRun, report, Date.now());
    if (await attempt(aiNewsApi.triageRun) && writeToo) await attempt(aiNewsApi.reportRun);
  };
  return (
    <>
      {noProfile && (
        <p className="hint resources-hint">
          The news agent needs a model to score and research items.{" "}
          <Button variant="link" onClick={() => navigate({ type: "settings", page: "ai" })}>Set up a profile</Button>
        </p>
      )}
      {!noProfile && lastError && (
        <p className="resources-news-failure">
          {lastError}{" "}
          <Button variant="link" disabled={triageRunning || reportRunning} onClick={() => void retry()}>Try again</Button>
        </p>
      )}
    </>
  );
}

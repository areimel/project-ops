import { Button } from "../../../components/common/Button";
import { Spinner } from "../../../components/common/Spinner";
import { useAiProfiles } from "../../../hooks/useAi";
import { aiNewsApi, useNewsAgentState } from "../../../hooks/useAiNews";
import { useAttempt } from "../../../hooks/useAttempt";
import { useShell } from "../../../shell/ShellContext";
import { agentStatus } from "./aiNewsModel";
import "./aiNews.css";

/** What the agent is doing now, for the News section's head. */
export function AiNewsRunning() {
  const text = agentStatus(useNewsAgentState(true));
  if (text === "") return null;
  return <span className="resources-news-agent" role="status"><Spinner label={text} /><span aria-hidden="true">{text}</span></span>;
}

/** What stops the agent: no AI profile yet, or its last run's failure. */
export function AiNewsNotices() {
  const { lastError, triageRunning } = useNewsAgentState(true);
  const { profiles, status } = useAiProfiles();
  const { navigate } = useShell();
  const attempt = useAttempt();
  const noProfile = status === "ready" && profiles.length === 0;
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
          <Button variant="link" disabled={triageRunning} onClick={() => void attempt(aiNewsApi.triageRun)}>Try again</Button>
        </p>
      )}
    </>
  );
}

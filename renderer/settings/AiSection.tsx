import { SectionHead } from "../components/common/SectionHead";
import { useAiProfiles } from "../hooks/useAi";
import { useFeature } from "../hooks/useFeatures";
import { AiNewsAgentField } from "./AiNewsAgentField";
import { AiProfilesField } from "./AiProfilesField";
import { AiRolesField } from "./AiRolesField";
import { SettingsSection } from "./SettingsSection";
import "./ai.css";

const PRIVACY = [
  "A job sends its text to the provider of the profile it uses. For chat that is your messages and the project, task, news and service details the assistant looks up. For the news agent it is news titles, summaries and article text.",
  "Folder paths are only ever sent in their shortened display form, and your API tokens are never sent.",
  "With a server on your own computer or private network, all of this stays on your network.",
  "Keys are stored encrypted on this computer and are never shown again.",
];

/** AI profiles, which job uses which, the news agent, and what leaves this computer. */
export function AiSection() {
  const { profiles, status, error } = useAiProfiles();
  const newsAgentOn = useFeature("ai-news");
  return (
    <SettingsSection id="set-ai" title="AI">
      <AiProfilesField profiles={profiles} status={status} error={error} />
      <AiRolesField profiles={profiles} />
      {newsAgentOn && <AiNewsAgentField />}
      <div className="settings-ai-block">
        <SectionHead level={3} title="What is sent" />
        {PRIVACY.map((t) => <p key={t} className="settings-muted">{t}</p>)}
      </div>
    </SettingsSection>
  );
}

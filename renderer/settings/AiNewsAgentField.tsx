import { useEffect, useRef, useState } from "react";
import { NEWS_AGENT_LIMITS } from "../../shared/ai/newsAgent";
import { Dropdown } from "../components/common/Dropdown";
import { Field } from "../components/common/Field";
import { SectionHead } from "../components/common/SectionHead";
import { Switch } from "../components/common/Switch";
import { TextArea } from "../components/common/TextArea";
import { useSetting, useSettings } from "../hooks/useSettings";
import { HOUR_OPTIONS, hourLabel } from "./aiSectionModel";

/** The interests text, saved when the field is left (or the page closes), not on every key. */
function InterestsField() {
  const [settings, save] = useSettings();
  const [draft, setDraft] = useState<string | null>(null);
  const pending = useRef<string | null>(null);
  pending.current = draft;

  const commit = () => {
    const sent = pending.current;
    if (sent === null) return;
    // A failed save keeps the text; the shell shows why.
    save({ aiNewsInterests: sent }).then(() => setDraft((d) => (d === sent ? null : d)), () => {});
  };
  const flush = useRef(commit);
  flush.current = commit;
  useEffect(() => () => flush.current(), []);

  return (
    <TextArea label="What matters to you" value={draft ?? settings.aiNewsInterests} onChange={setDraft} onBlur={commit}
      maxLength={NEWS_AGENT_LIMITS.interests} rows={4} />
  );
}

export function AiNewsAgentField() {
  const [triage, setTriage] = useSetting("aiNewsTriage");
  const [hour, setHour] = useSetting("aiNewsReportHour");
  return (
    <div className="settings-ai-block">
      <SectionHead level={3} title="News agent" />
      <Field label="Score new items after each news refresh">
        <Switch label="Score new items after each news refresh" checked={triage} onChange={setTriage} />
      </Field>
      <InterestsField />
      <p className="hint">Your stack and services are used already. Add anything else: tools, topics to follow, topics to ignore. This text is sent to the model, so leave out client names.</p>
      <Field label="Write the daily report from">
        <Dropdown label="Write the daily report from" options={HOUR_OPTIONS} selected={hour} buttonText={hourLabel(hour)}
          className="settings-picker settings-ai-scroll" reveal onSelect={setHour} />
      </Field>
    </div>
  );
}

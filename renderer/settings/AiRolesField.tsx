import type { AiProfileView } from "../../shared/ai/profiles";
import { Dropdown } from "../components/common/Dropdown";
import { Field } from "../components/common/Field";
import { SectionHead } from "../components/common/SectionHead";
import { useFeature } from "../hooks/useFeatures";
import { useSetting } from "../hooks/useSettings";
import { roleChoice, visibleRoles, withRole } from "./aiSectionModel";

/** One profile per job; a job left on "Default profile" has no entry in the setting. */
export function AiRolesField({ profiles }: { profiles: AiProfileView[] }) {
  const [roles, setRoles] = useSetting("aiRoles");
  const [defaultId] = useSetting("aiDefaultProfile");
  const chat = useFeature("ai-chat");
  const news = useFeature("ai-news");
  return (
    <div className="settings-ai-block">
      <SectionHead level={3} title="Models for each job" />
      {visibleRoles({ chat, news }).map((r) => {
        const c = roleChoice(r.id, roles, defaultId, profiles);
        return (
          <Field key={r.id} label={r.name} hint={r.description}>
            <Dropdown label={r.name} options={c.options} selected={c.selected} buttonText={c.label} disabled={profiles.length === 0}
              className="settings-picker settings-ai-scroll" reveal onSelect={(id) => setRoles(withRole(roles, r.id, id))} />
          </Field>
        );
      })}
    </div>
  );
}

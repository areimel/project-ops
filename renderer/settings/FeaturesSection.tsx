import { featureRows } from "../../shared/features";
import type { FeatureId } from "../../shared/features";
import { Badge } from "../components/common/Badge";
import { Field } from "../components/common/Field";
import { Switch } from "../components/common/Switch";
import { useFeatureOverrides } from "../hooks/useFeatures";
import { SettingsSection } from "./SettingsSection";

/** Settings > Features: the core features, each a switch. A blocked one shows off and says what it needs; its own choice comes back with the dependency. */
export function FeaturesSection() {
  const [overrides, setFeature] = useFeatureOverrides();
  const rows = featureRows(overrides);
  const stable = rows.filter((r) => r.def.stage === "stable");
  const experimental = rows.filter((r) => r.def.stage === "experimental");
  const row = ({ def, on, blockedBy }: (typeof rows)[number]) => (
    <Field key={def.id} label={def.name} hint={blockedBy ? `${def.description} Needs ${blockedBy}.` : def.description}>
      <div className="settings-features-row">
        <Switch label={def.name} checked={on} disabled={blockedBy !== null} onChange={(v) => setFeature(def.id as FeatureId, v)} />
        {def.stage === "experimental" && <Badge variant="outline">Experimental</Badge>}
      </div>
    </Field>
  );
  return (
    <SettingsSection id="set-features" title="Features">
      {stable.map(row)}
      {experimental.length > 0 && (
        <>
          <h3 className="kicker">Experimental</h3>
          <p className="hint">Experimental features are new and may change or go away.</p>
          {experimental.map(row)}
        </>
      )}
    </SettingsSection>
  );
}

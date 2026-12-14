import { Dropdown } from "../components/common/Dropdown";
import { Field } from "../components/common/Field";
import { Switch } from "../components/common/Switch";
import { useSetting } from "../hooks/useSettings";
import { newsRefreshLabel, newsRefreshOptions } from "./newsSettingsModel";
import { SettingsSection } from "./SettingsSection";

/** The news strip and how often the sources are fetched. The sources themselves are on the Resources screen. */
export function NewsSection() {
  const [strip, setStrip] = useSetting("newsStrip");
  const [minutes, setMinutes] = useSetting("newsRefreshMinutes");
  return (
    <SettingsSection id="set-news" title="News">
      <Field label="Show the news strip" hint="A line under the title bar on every screen with the latest items from your news sources. It is hidden when there is nothing to show.">
        <Switch label="Show the news strip" checked={strip} onChange={setStrip} />
      </Field>
      <Field label="Refresh news" hint="How often the app fetches your news sources. Off fetches only when you press Refresh on the Resources screen.">
        <Dropdown label="Refresh news" options={newsRefreshOptions(minutes)} selected={minutes} buttonText={newsRefreshLabel(minutes)}
          className="settings-picker" onSelect={setMinutes} />
      </Field>
    </SettingsSection>
  );
}

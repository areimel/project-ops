import { Button } from "../components/common/Button";
import { Field } from "../components/common/Field";
import { Switch } from "../components/common/Switch";
import { useAttempt } from "../hooks/useAttempt";
import { useNow } from "../hooks/useNow";
import { useSetting } from "../hooks/useSettings";
import { useUpdate } from "../hooks/useUpdate";
import { useShell } from "../shell/ShellContext";
import { canCheck, updateStatusText } from "../shell/update/updateModel";

/** Settings > General: the daily check, where the update stands, Check now, and View update while a release is known. */
export function UpdatesField() {
  const [daily, setDaily] = useSetting("updateCheck");
  const { state, check } = useUpdate();
  const { openUpdate } = useShell();
  const attempt = useAttempt();
  const now = useNow([state.checkedAt]);
  return (
    <Field label="Updates" hint="The app looks for a newer release on its releases page. Nothing is downloaded until you choose Install.">
      <div className="settings-updates">
        <label className="settings-updates-switch">
          <Switch label="Check for updates once a day" checked={daily} onChange={setDaily} />
          <span>Check for updates once a day</span>
        </label>
        <p className="settings-muted settings-updates-status" aria-live="polite">{updateStatusText(state, now)}</p>
        {state.error && <p className="settings-note is-error">{state.error}</p>}
        <div className="btn-row">
          <Button variant="quiet" icon="reload" disabled={!canCheck(state)} onClick={() => void attempt(check)}>Check now</Button>
          {state.enabled && state.release && <Button variant="link" onClick={openUpdate}>View update</Button>}
        </div>
      </div>
    </Field>
  );
}

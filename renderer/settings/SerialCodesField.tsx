import { useEffect, useMemo, useState } from "react";
import { Field } from "../components/common/Field";
import { SerialTag } from "../components/common/SerialTag";
import { TextField } from "../components/common/TextField";
import { useProjects } from "../hooks/useProjects";
import { useSetting } from "../hooks/useSettings";
import { projectCount } from "../utils/projectText";
import { applyCode, collisionText, draftProblem, serialCodeRows, type SerialCodeRow } from "./serialCodesModel";

/** One category: its override field (saved on blur or Enter) and the code in force. */
function CodeRow({ row, onSave }: { row: SerialCodeRow; onSave(key: string, text: string, auto: string): void }) {
  const [text, setText] = useState(row.override);
  useEffect(() => setText(row.override), [row.override]);
  const problem = draftProblem(text);
  const commit = () => {
    if (problem) return;
    onSave(row.key, text, row.auto);
    setText((t) => t.trim().toUpperCase() === row.auto ? "" : t.trim().toUpperCase());
  };
  return (
    <li className="settings-serial-row">
      <span className="settings-serial-name">{row.label}</span>
      <span className="settings-muted">{projectCount(row.projects)}</span>
      {row.key
        ? <TextField label={`Serial code for ${row.label}`} hideLabel className="settings-serial-input" value={text} maxLength={3}
            placeholder={row.auto} spellCheck={false} error={problem ?? undefined}
            onChange={setText} onEnter={commit} onBlur={commit} />
        : <span className="settings-muted">Automatic</span>}
      <SerialTag serial={`${row.code}-0000`} size="sm" />
    </li>
  );
}

export function SerialCodesField() {
  const { projects } = useProjects();
  const [codes, setCodes] = useSetting("categoryCodes");
  const rows = useMemo(() => serialCodeRows(projects, codes), [projects, codes]);
  const collisions = collisionText(rows);
  const save = (key: string, text: string, auto: string) => {
    const next = applyCode(codes, key, text, auto);
    if (next !== codes) setCodes(next);
  };
  return (
    <Field label="Serial codes" hint={"The letters in each project's serial (DT\u20110023). Leave a field blank to use the automatic code."}>
      {rows.length === 0
        ? <p className="hint">Serial codes appear once you have projects.</p>
        : (
          <div className="settings-serial">
            <ul className="settings-serial-list">
              {rows.map((r) => <CodeRow key={r.key} row={r} onSave={save} />)}
            </ul>
            {collisions.map((c) => <p key={c} className="hint settings-serial-clash tone-accent">{c}</p>)}
          </div>
        )}
    </Field>
  );
}

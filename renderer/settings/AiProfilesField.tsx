import { useRef, useState } from "react";
import type { AiProfileView } from "../../shared/ai/profiles";
import type { AiTestResult } from "../../shared/ai/request";
import { isSuperseded } from "../../shared/superseded";
import { Badge } from "../components/common/Badge";
import { Button } from "../components/common/Button";
import { EmptyState } from "../components/common/EmptyState";
import { List, ListRow } from "../components/common/List";
import { SectionHead } from "../components/common/SectionHead";
import { Spinner } from "../components/common/Spinner";
import { aiApi } from "../hooks/useAi";
import { useAttempt } from "../hooks/useAttempt";
import { useSetting } from "../hooks/useSettings";
import { useShell } from "../shell/ShellContext";
import { errorMessage } from "../utils/errorMessage";
import { AiProfileDialog } from "./AiProfileDialog";
import { addDisabledReason, oneLine, profileRows, type ProfileRow } from "./aiSectionModel";

type TestState = "running" | AiTestResult;

interface Props { profiles: AiProfileView[]; status: "loading" | "ready" | "error"; error: string | null }

/** The saved profiles with Test, Edit, Remove and "Make default", and the dialog that adds or edits one. */
export function AiProfilesField({ profiles, status, error }: Props) {
  const [defaultId, setDefaultId] = useSetting("aiDefaultProfile");
  const [editing, setEditing] = useState<AiProfileView | "new" | null>(null);
  const [tests, setTests] = useState<Record<string, TestState | undefined>>({});
  const latest = useRef<Record<string, number>>({});
  const attempt = useAttempt();
  const { confirm } = useShell();
  const full = addDisabledReason(profiles.length);

  /** Only the newest test of a profile may set its line; an edit forgets it. */
  const settle = (id: string) => {
    const mine = (latest.current[id] ?? 0) + 1;
    latest.current[id] = mine;
    return (state: TestState | undefined) => { if (latest.current[id] === mine) setTests((t) => ({ ...t, [id]: state })); };
  };
  const test = async (id: string) => {
    const show = settle(id);
    show("running");
    try {
      show(await aiApi.testProfile(id));
    } catch (e) {
      show(isSuperseded(e) ? undefined : { ok: false, text: errorMessage(e), ms: 0 });
    }
  };
  const remove = async (row: ProfileRow) => {
    const ok = await confirm({ title: `Remove ${row.name}?`, body: "The profile and its saved key are deleted.", confirmLabel: "Remove", danger: true });
    if (ok) await attempt(() => aiApi.removeProfile(row.id));
  };
  const add = (
    <Button variant="quiet" icon="plus" disabled={full !== null} title={full ?? undefined} onClick={() => setEditing("new")}>Add profile</Button>
  );

  return (
    <div className="settings-ai-block">
      <SectionHead level={3} title="Profiles" end={profiles.length > 0 ? add : undefined} />
      {status === "loading" && <Spinner label="Loading profiles" />}
      {status === "error" && <p className="settings-note is-error" role="alert">{error}</p>}
      {status === "ready" && profiles.length === 0 && (
        <EmptyState icon="cpu" title="No profiles yet"
          body="A profile is one connection to a model: a provider or a local server, a model and, when needed, an API key." action={add} />
      )}
      {profiles.length > 0 && (
        <List label="AI profiles" className="settings-ai-list">
          {profileRows(profiles, defaultId).map((row) => {
            const result = tests[row.id];
            return (
              <ListRow key={row.id} wrap
                title={
                  <span className="settings-ai-title">
                    <span className="settings-ai-name">{row.name}</span>
                    {row.isDefault && <Badge variant="solid">Default</Badge>}
                    {row.missingKey && <Badge variant="outline">No key</Badge>}
                  </span>
                }
                secondary={
                  <span className="settings-ai-body">
                    <span className="settings-muted">{`${row.provider} · ${row.model} · ${row.host}`}</span>
                    {result === "running" && <Spinner label={`Testing ${row.name}`} />}
                    {result && result !== "running" && (
                      <span className={`settings-ai-result ${result.ok ? "tone-success" : "tone-danger"}`} role="status">
                        <span className={result.ok ? "settings-ai-reply" : undefined} title={result.text}>{oneLine(result.text)}</span>
                        {result.ok && <span>{result.ms} ms</span>}
                      </span>
                    )}
                  </span>
                }
                trailing={
                  <span className="settings-ai-actions">
                    {!row.isDefault && <Button variant="link" onClick={() => setDefaultId(row.id)}>Make default</Button>}
                    <Button variant="quiet" disabled={result === "running"} onClick={() => void test(row.id)}>Test</Button>
                    <Button variant="quiet" icon="edit" onClick={() => setEditing(profiles.find((p) => p.id === row.id) ?? null)}>Edit</Button>
                    <Button variant="quiet" icon="trash" onClick={() => void remove(row)}>Remove</Button>
                  </span>
                }
              />
            );
          })}
        </List>
      )}
      {editing !== null && (
        <AiProfileDialog profile={editing === "new" ? null : editing}
          onSaved={(id) => { settle(id)(undefined); }} onClose={() => setEditing(null)} />
      )}
    </div>
  );
}

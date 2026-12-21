import { IDLE_UPDATE, type UpdateState } from "../../../../../shared/update";
import { UpdateDialog } from "../../../../shell/update/UpdateDialog";
import { updateDialogModel } from "../../../../shell/update/updateModel";
import type { CatalogueEntry } from "../../types";

const noop = () => {};
const RELEASE = {
  version: "0.2.0", date: "2026-12-12T10:00:00Z",
  notes: "Scans run in the background on a schedule.\nThe dashboard shows a year of commits.\nFixed: a task dropped below Done's 20th card was hidden.",
};
const state = (over: Partial<UpdateState>): UpdateState => ({
  ...IDLE_UPDATE, current: "0.1.0", enabled: true, phase: "available", release: RELEASE, checkedAt: 0, canInstall: true, ...over,
});
const show = (s: UpdateState) => <UpdateDialog inline model={updateDialogModel(s, "linux")} onAction={noop} onClose={noop} />;

export const entry = {
  id: "update-dialog",
  title: "Update dialog",
  family: "patterns",
  source: "renderer/shell/update/UpdateDialog.tsx",
  exports: ["UpdateDialog", "updateDialogModel"],
  purpose: "The one dialog about the app's own update, mounted once by the shell: a file plate (hazard band, version readouts), where things stand, the download's progress, the way by hand when the app cannot install, and the release notes as plain text.",
  useFor: [
    "Opening from the footer's update cell, the dashboard's update row, the toast, Settings > General and the Check for updates command (useShell().openUpdate()).",
    "A new update step: add the phase's title, status and buttons to updateDialogModel and a test; the component draws whatever the model says.",
  ],
  notFor: [
    "Any other dialog: it is wired to update:* through the shell's useUpdateNotice, never mounted by a screen.",
    "Copying the commands from the page: the Copy button asks main (update:copy-commands), the page never touches the clipboard.",
  ],
  snippet: "const { openUpdate } = useShell();\n<Button variant=\"link\" onClick={openUpdate}>View update</Button>",
  specimens: [
    { label: "Available, installs here", wide: true, render: () => show(state({})) },
    { label: "Downloading", wide: true, render: () => show(state({ phase: "downloading", percent: 42 })) },
    { label: "Ready", wide: true, render: () => show(state({ phase: "ready" })) },
    { label: "Cannot install here (fallback)", wide: true, render: () => show(state({ canInstall: false, installNote: "This copy was not installed from the .deb, so it cannot update itself." })) },
    { label: "Failed", wide: true, render: () => show(state({ error: "The package did not match its checksum, so it was not installed." })) },
    { label: "Up to date", wide: true, render: () => show(state({ phase: "current", release: null })) },
  ],
  notes: [
    "Specimens are built from fixed states through updateDialogModel, never from IPC; the dialog is shown in place with its inline prop.",
    "Later and Close only close the dialog; a download goes on while it is closed, and the footer cell shows its percent.",
  ],
} satisfies CatalogueEntry;

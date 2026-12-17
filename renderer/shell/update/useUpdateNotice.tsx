import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { isSuperseded } from "../../../shared/superseded";
import { showsUpdateNotice } from "../../../shared/update";
import type { ToastAction, ToastKind } from "../../components/common/Toast";
import { useSetting, useSettingsLoaded } from "../../hooks/useSettings";
import { updateApi, useUpdate } from "../../hooks/useUpdate";
import { errorMessage } from "../../utils/errorMessage";
import type { HandlerRegistry } from "../handlerRegistry";
import { UpdateDialog } from "./UpdateDialog";
import { updateCellLabel, updateDialogModel, updateToastDue, updateToastText, type UpdateAction } from "./updateModel";

interface Options {
  registry: HandlerRegistry;
  toast(kind: ToastKind, message: string, action?: ToastAction): void;
}

export interface UpdateNotice {
  /** Whether the dialog is open (it owns the keyboard then). */
  open: boolean;
  openDialog(): void;
  /** The footer cell, or null while there is no notice. */
  cell: { label: string; onOpen(): void } | null;
  /** The dialog, rendered once by the shell. */
  node: ReactNode;
}

/**
 * The shell's side of the app's updates: the one update dialog, the footer cell, the `shell.check-updates`
 * command and the toast the first time a release is seen in this session.
 */
export function useUpdateNotice({ registry, toast }: Options): UpdateNotice {
  const { state } = useUpdate();
  const [skipped, setSkipped] = useSetting("updateSkippedVersion");
  const loaded = useSettingsLoaded();
  const [open, setOpen] = useState(false);
  const shown = useRef(new Set<string>());
  const openDialog = useCallback(() => setOpen(true), []);
  const close = useCallback(() => setOpen(false), []);

  const run = useCallback((work: () => Promise<void>, success?: string) => {
    work().then(
      () => { if (success) toast("success", success); },
      (e: unknown) => { if (!isSuperseded(e)) toast("error", errorMessage(e)); },
    );
  }, [toast]);

  useEffect(() => registry.register({
    "shell.check-updates": () => { run(updateApi.check); setOpen(true); },
  }), [registry, run]);

  // Once per release per session, never for a skipped one, and not while the dialog already shows it.
  useEffect(() => {
    if (!loaded) return;
    const version = updateToastDue(state, skipped, shown.current);
    if (!version) return;
    shown.current.add(version);
    if (!open) toast("info", updateToastText(version), { label: "View", run: openDialog });
  }, [loaded, state, skipped, open, toast, openDialog]);

  const onAction = (action: UpdateAction | "copy") => {
    switch (action) {
      case "download": run(updateApi.download); break;
      case "install": run(updateApi.install); break;
      case "check": run(updateApi.check); break;
      case "open-release": run(updateApi.openRelease); break;
      case "copy": run(updateApi.copyCommands, "Commands copied"); break;
      case "skip":
        if (state.release) setSkipped(state.release.version);
        close();
        break;
      case "later": close(); break;
    }
  };

  const notice = loaded && showsUpdateNotice(state, skipped);
  return {
    open,
    openDialog,
    cell: notice ? { label: updateCellLabel(state), onOpen: openDialog } : null,
    node: open ? <UpdateDialog model={updateDialogModel(state, window.app.platform)} onAction={onAction} onClose={close} /> : null,
  };
}

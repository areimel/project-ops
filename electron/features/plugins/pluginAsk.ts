// The one confirmation dialog of plugin changes: a warning box on the main window, Cancel the default.
import { dialog } from "electron";
import { getWindow } from "../../window";

/** True only when the owner picked the confirm button. `dialog.showMessageBox` is looked up at call time (the e2e fixture stubs it). */
export async function askOwner(o: { message: string; detail: string; confirm: string }): Promise<boolean> {
  const parent = getWindow();
  const opts = {
    type: "warning" as const, buttons: [o.confirm, "Cancel"], defaultId: 1, cancelId: 1, noLink: true,
    message: o.message, detail: o.detail,
  };
  const r = parent ? await dialog.showMessageBox(parent, opts) : await dialog.showMessageBox(opts);
  return r.response === 0;
}

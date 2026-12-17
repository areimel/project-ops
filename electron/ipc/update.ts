import { checkForUpdate, copyUpdateCommands, downloadUpdate, installUpdate, openReleasePage, updateState } from "../features/update/update";
import { handle } from "./handle";
import { v } from "./validate";

// No channel takes an argument: every action is about the release main found (features/update/update.ts).
export function register(): void {
  handle("update:state", v.none, () => updateState());
  handle("update:check", v.none, () => checkForUpdate());
  handle("update:download", v.none, () => downloadUpdate());
  handle("update:install", v.none, () => { installUpdate(); });
  handle("update:open-release", v.none, () => { openReleasePage(); });
  handle("update:copy-commands", v.none, () => { copyUpdateCommands(); });
}

import type { UpdateState } from "../update";
import { event, invoke } from "./define";

// The app's own updates (electron/features/update/). Main holds the release it found; no channel takes a version,
// a URL, a path or a command from the page, so every action is about "the release main knows".
export const updateIpc = {
  "update:state": invoke<[], UpdateState>(),
  "update:check": invoke<[], void>(),             // now, whatever the schedule; quiet when a check or download runs
  "update:download": invoke<[], void>(),          // the known release's package, verified against its SHA-512
  "update:install": invoke<[], void>(),           // runs the package manager, then quits and restarts the app
  "update:open-release": invoke<[], void>(),      // the known release's page, or the releases list
  "update:copy-commands": invoke<[], void>(),     // main writes the fallback's terminal commands to the clipboard
  "update:state-changed": event<UpdateState>(),
} as const;

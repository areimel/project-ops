import type { ServicePatch, ServiceView, UsageRefreshState } from "../usage/services";
import { event, invoke } from "./define";

// The owner's services and their usage meters (the Resources screen). A token travels page -> main once, in
// usage:set-token, and is never sent back; views carry `hasToken` only. Main fetches usage from the fixed hosts in
// USAGE_HOSTS; no channel takes a URL, host or command.
export const usageIpc = {
  "usage:list": invoke<[], ServiceView[]>(),
  "usage:create": invoke<[patch: ServicePatch], ServiceView>(),               // needs a name; live needs an account
  "usage:update": invoke<[id: string, patch: ServicePatch], ServiceView>(),   // provider in a patch is ignored
  "usage:remove": invoke<[id: string], void>(),                              // also deletes its token
  "usage:set-token": invoke<[id: string, token: string | null], void>(),     // null removes; refused without a keyring
  "usage:refresh": invoke<[id: string | null], void>(),                      // null = every live service with a token
  "usage:refresh-state": invoke<[], UsageRefreshState>(),
  "usage:open": invoke<[id: string], void>(),                                // the record's url, https only
  "usage:changed": event<ServiceView[]>(),                                   // after every write
  "usage:refresh-state-changed": event<UsageRefreshState>(),
} as const;

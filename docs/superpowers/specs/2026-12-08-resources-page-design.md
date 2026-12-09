# Resources page: links and live usage meters (design)

Date: 2026-12-08. Status: approved; the code wins where the build differs (see "As built", added when done).

## Context
The owner wants a fourth screen, **Resources**: the hosting/tool links that today sit in the dashboard sidebar, plus widgets that show how much of each service's free or paid allowance is used (GitHub Actions minutes, Cloudflare Workers requests, ...). Goal stated: **avoid overages** — spot a service near its limit before the period runs out, and see it flagged on the dashboard.

Answers from the owner:
- Credits come from **live API fetches** (main process, stored tokens).
- **Live only**: providers without a documented API (Netlify credit plans) are not built now.
- Widgets: provider presets, custom meters, renewal/billing dates, notes per service.
- Links **move** to Resources; the dashboard sidebar keeps a compact teaser.
- Fetch on a **background schedule** in main, so dashboard flags stay current.

This changes a core rule: the app has had **no network and no secrets** (CLAUDE.md "Network. None"). The page CSP stays `connect-src 'none'`; only main talks to two fixed API hosts.

## Approaches (recommendation: A)
- **A. Services collection + main-side fetchers (chosen).** A `services` collection (one record per service: provider, account config, plan, renewal, notes, meters) and a separate, non-exported encrypted token table. Main fetches with `net.fetch` to an allowlist of hosts, pure parsers turn responses into meter values. Fits the existing collection/IPC/pushStore patterns.
- B. Tokens in settings + fetch in page via a relaxed CSP: rejected — breaks the sandboxed-page model and would export tokens.
- C. Separate helper process/CLI: rejected — more moving parts for no gain.

## Design

**Providers (v1, live):**
- `github` — `GET https://api.github.com/users/{login}/settings/billing/usage` (or `/organizations/{org}/...`), `X-GitHub-Api-Version` header; sum `quantity` where `product == "actions"` and `unitType == "minutes"` for the current UTC month. Token: fine-grained PAT with **Plan: read** (user) / org billing read. Limit is owner-set (preset 2000 Free / 3000 Pro); resets on the 1st, UTC.
- `cloudflare` — `POST https://api.cloudflare.com/client/v4/graphql`, `workersInvocationsAdaptive { sum { requests } }` for today UTC, filtered by `accountTag`. Token: **Account Analytics: Read**. Limit preset 100 000/day (Free); resets 00:00 UTC.
- `custom` — owner-entered meters (name, unit, used, limit, reset day). No token, no fetch. (My call: custom meters were asked for and need no API, so "live only" applies to providers, not to these.)

**Data (`shared/usage/services.ts`)** — `ServiceFields`: `name`, `provider` (`github|cloudflare|custom`), `account` (login/org/accountTag, plain), `accountKind` (`user|org`, github only), `url` (dashboard link, https via `healLink`), `plan` (label), `renewal` (`YYYY-MM-DD|null`), `notes` (plain, ≤2000, no secrets — same warning as site notes), `meters[]` (`key`, `label`, `unit`, `used`, `limit`, `resetsAt`, `source: live|manual`, `fetchedAt`), `lastError` (owner-readable, main-written). Max 50 services, 8 meters each. `healService`, `healServicePatch`, `servicePatchProblem`, `toServiceView` (adds `hasToken: boolean`, never the token). `usageModel` pure helpers: `meterLevel(used, limit)` → `ok|warn(≥80%)|over(≥100%)`, `daysToReset`, `renewalCountdown`.

**Store** — migration `003_services.ts` (`services` + child `service_meters`; copy the `ID/STAMPS` helpers locally), mapper `electron/store/mappers/services.ts` in `TABLE_DEFS`/`PARENT_FIRST`, `targets()` in `dataTransfer.ts` (exported). Tokens: table `service_tokens(service_id PK REFERENCES services(id) ON DELETE CASCADE, cipher BLOB)` in the same migration, accessed only by `electron/store/tokens.ts` with direct SQL — **not** in `TABLE_DEFS`, never exported, cleared by reset and import.
- Encryption: Electron `safeStorage`; refuse to save a token when `!isEncryptionAvailable()` or Linux backend is `basic_text` (owner-readable error: "No system keyring found; live usage needs one."). Decrypt with `decryptStringAsync`.

**IPC part `usage:`** (`resources:` is taken by links) — `usage:list`, `usage:create`, `usage:update` (healed patch), `usage:remove`, `usage:set-token(id, token|null)` (write-only; `v.string({max: 512})`, charset `[A-Za-z0-9_\-.]`), `usage:refresh(id|null)`, `usage:open(id)` (opens `url` via `openExternalHttps`), pushes `usage:changed`, `usage:refresh-state`. No channel takes a URL or host; hosts are constants in main.

**Fetch (`electron/features/usage.ts` + pure `usageCore.ts`)** — `net.fetch` only to `ALLOWED_HOSTS = {api.github.com, api.cloudflare.com}`, `redirect: "error"`, 15 s `AbortController` timeout, 1 MB body cap, token only in the `Authorization` header and never logged. Parsers (`parseGithubUsage`, `parseCloudflareUsage`) and request builders are pure and tested with fixture JSON. Errors map to owner text (401/403 → "Token rejected — check its permissions", 404 → "Account not found", network → "Could not reach …"). Writes use `update(id, …, { keepUpdatedAt: true })`. One refresh at a time with the superseded counter; aborted in `shutdownProjects`'s sibling `shutdownUsage` from the real shutdown path.
- **Schedule:** setting `usageRefreshHours` (default 6, `0` = off) in `shared/settings.ts`; main runs a refresh 60 s after start, then every N hours; skipped when no service has a token.

**Resources screen (`renderer/apps/resources/`)** — id `resources`, icon new `gauge` path, `Ctrl+4` (styleguide moves to 5 in dev). Commands `resources.refresh` (F5? no — F5 is projects; use palette + `r`), `resources.add-service`, `resources.add-link` (palette). Layout (frontend-design pass, Kojima industrial language, tokens only):
```
┌ plate: RESOURCES · as of 14:02 · next refresh 20:02 · [Refresh] ──────────┐
│ readouts: services 4 · near limit 1 · over 0 · renewals ≤30d 2            │
├ Usage ───────────────────────────────────────┬ Renewals ─────────────────┤
│ ▣ GitHub (areimel)  Actions min  1 640/2 000 │ Cloudflare Pro  T-12      │
│   ██████████████████░░░  82%  resets in 23 d │ Netlify Pro     T-27      │
│ ▣ Cloudflare  Workers req  12 k/100 k  today │                           │
│ ▣ Custom: Supabase DB  310/500 MB  (manual)  │                           │
├ Links (grouped, moved from dashboard; Add/Edit via LinkDialog) ──────────┤
└──────────────────────────────────────────────────────────────────────────┘
```
Service card: name, provider badge, meters as bars with tone (`.tone-*`), "updated 2 h ago", error line, buttons Open, Edit, Refresh. `ServiceDialog` (`FormDialog`): provider, name, account, plan, url, renewal, notes, meter limits, custom meters, and a **token field** (password input, shows "Token saved" + Replace/Remove, never the value).

**Dashboard** — sidebar Resources becomes a teaser (first 6 links + "Open resources"); `usageAttention(services, now)` adds rows kind `usage`: over limit (danger), ≥80% (accent), renewal ≤7 days (accent), fetch error (muted); routed in `AttentionPanel` to `open/resources`. `statusLine` does not count them as projects.

## Contract

`shared/usage/services.ts` (record, limits, heal, patch heal, patch problem, `PROVIDER_METERS`, `USAGE_HOSTS`, view) and
`shared/ipc/usage.ts` (the `usage:*` channels) are the contract the store, main fetch and the screen build against.

## Notes

- Netlify is left out: its credit-based plans have no documented usage API. A live adapter can be added when one exists.
- GitHub's usage report gives minutes used, not the plan's allowance, so the limit is the owner's (preset 2000, Free).
- Live API calls are never exercised by tests or captures (no tokens there); the owner checks a real token by hand.

## As built

- The store has a new child kind, `objects` (ordered rows of objects), used by `service_meters`; the meter limit column is `limit_value`.
- Main is split into `usage.ts` (edits, tokens, open), `usageRun.ts` (refresh, state, schedule), `usageFetch.ts` (the one request) and `usageCore.ts` (pure).
- A single-service refresh runs beside a full one and never moves the schedule; a second full refresh joins the running one. The schedule checks every 15 minutes.
- Changing a live service's account clears its readings and error; a reading or error that arrives for the old account is dropped.
- The dashboard teaser shows the first six links; `dashboard.add-link` is gone (`resources.add-link` replaces it).
- Not built: a Settings control for `usageRefreshHours` (the setting exists, default 6), and styleguide entries for the Resources parts (all app-local).

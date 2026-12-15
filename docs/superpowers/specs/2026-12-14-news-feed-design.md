# News feed design

Date: 2026-12-14. Status: approved by the owner before the build. The code wins where it differs; differences are listed in a last section "As built" once the build is done.

## Context

The owner wants to watch the services their projects depend on from inside Project Ops: status and downtime, and announcements such as a host shipping a new PHP or Node version. Today the Resources screen shows usage meters, renewals and links, and main fetches only from two fixed hosts.

The feature adds a modular fetch engine in main (one adapter per source type: RSS, JSON, API, page scrape) and three views of the result: a News section on the Resources page, a News Preview on the dashboard, and an app-wide scrolling `NewsStrip`.

Decisions the owner made:

- **Sources:** a built-in preset catalogue plus the owner's own https addresses.
- **Scraping:** CSS selectors typed into the source dialog, with a Test button.
- **Placement:** the strip on every screen (with a setting to hide it); the preview on the dashboard.
- **Incidents:** items carry a kind; an open incident is flagged in danger colour, leads the strip, adds a Needs attention row and counts in the Resources badge.

My calls (not yet confirmed by the owner):

- News items are a cache, not owner data: capped, never exported, cleared by reset. Sources are exported.
- "New" is one `seen at` time (items newer than the last visit to the News section), not per-item read state.
- Two new dependencies: `fast-xml-parser` (RSS and Atom) and `node-html-parser` (selectors). Both are pure JS with no build scripts. Versions and licences are checked before install.
- Refresh interval is a setting, `newsRefreshMinutes` (0 to 1440, default 30, 0 = off).
- No tokens for news sources in this version (public feeds only).

## Approaches considered

1. **Adapter registry in main, beside the usage fetcher (chosen).** Pure adapters (`request` + `parse`) behind one registry, one guarded fetch function, one run loop modelled on `usageRun.ts`. Fits the existing split of pure core and thin electron file, and each adapter is testable on fixture text.
2. **Extend the services record with a feed.** Rejected: a service is an account with meters; a feed has no account and many feeds belong to no service. Merging them would bolt flags onto `ServiceFields`.
3. **Fetch in the renderer.** Rejected: the page CSP is `connect-src 'none'` and that stays.

## The network rule change

Main gains a second kind of request: owner-supplied https addresses. This is a deliberate exception to "no channel takes a URL", in the same class as the healed link patches. The guard:

- `newsGuard.ts` (pure, tested): https only, no credentials, default port, at most 2048 characters; refuses IP literals, `localhost`, single-label names and `.local`/`.internal`/`.lan` names; `isPublicAddress(ip)` refuses loopback, private, link-local, CGNAT and unique-local ranges (v4 and v6, including v4-mapped).
- `newsFetch.ts`: resolves the host with `dns.lookup(all)` and refuses unless every address is public, then `net.fetch` with `credentials: "omit"`, a 15 s timeout and a 2 MB body cap. Redirects: follow at most 3 hops by hand with the guard re-run on each hop if `net.fetch` supports `redirect: "manual"` (check the Electron 45 docs first); otherwise `redirect: "error"` with the text "This address redirects; use the final address."
- Responses are parsed to plain text only (tags stripped, whitespace collapsed, lengths capped). No HTML is ever sent to the page. Item links pass `healLink` on store and `openExternalHttps` at open.
- Known limit, to be documented: the DNS check and the request are not atomic, so DNS rebinding is not fully closed.

## Data

- **`news_sources`** collection (`newsSourceSpec`, `shared/news/sources.ts`, max 40), main-only, opened by `electron/store/newsSources.ts`. Fields: `name`, `kind` (`rss` | `json` | `api` | `scrape`, fixed after create), `url`, `preset` (catalogue id or ""), `enabled`, `itemKind` (default kind for its items), `api` (`statuspage` | `github-releases` | ""), the field map `itemsAt`, `titleAt`, `linkAt`, `dateAt`, `summaryAt` (dot paths for `json`, selectors for `scrape`), and main-written `lastError`, `lastFetchedAt`. Patch heal and `newsSourcePatchProblem` follow `healServicePatch` / `servicePatchProblem`.
- **`news_items`** table, not a collection (like `service_tokens`): `electron/store/newsItems.ts` with plain SQL. Columns: `id` (hash of source id + guid), `source_id` (cascade), `guid`, `title`, `url`, `summary`, `kind` (`incident` | `maintenance` | `release` | `announcement`), `state` (`open` | `resolved` | null), `published_at`, `fetched_at`. Retention: 100 per source and 90 days; the view returns the newest 300.
- `meta.news_seen_at` holds the seen time.
- Migration `005_news` (new file, entry in `migrations/index.ts`); mapper `electron/store/mappers/newsSources.ts` added to `TABLE_DEFS`.
- Export and import: `news-sources` joins `COLLECTION_NAMES` and `targets()`; reset also clears `news_items` and the seen time; import and reset call `invalidateNews()`.
- Presets: `shared/news/presets.ts`, a fixed table (GitHub, Cloudflare, Netlify, Vercel and npm status pages through the `statuspage` API adapter; Node.js and PHP release feeds; more as verified). Every preset URL is fetched once during the build to confirm it answers and to save a fixture.

## Engine (main)

New folder `electron/features/news/`:

| File | Role |
| --- | --- |
| `adapters/types.ts` | `NewsAdapter { request(source): NewsRequest; parse(body, source, now): RawItem[] }` (pure) |
| `adapters/rss.ts`, `json.ts`, `api.ts`, `scrape.ts` | one adapter each; `api.ts` holds a small provider table (Statuspage incidents and maintenances with open/resolved state; GitHub releases) |
| `adapters/index.ts` | `ADAPTERS: Record<NewsSourceKind, NewsAdapter>`, the one registry |
| `newsCore.ts` | pure: clean text, classify kind by keyword when the source gives none, item id, merge with stored items, retention |
| `newsGuard.ts`, `newsFetch.ts` | the guard and the one request function (above) |
| `newsRun.ts` | refresh one or all enabled sources, 3 at a time, superseded by counter, schedule, `invalidateNews`, `shutdownNews` |
| `news.ts` | what the handlers call: sources CRUD, presets, test, items, open, mark seen |

Reuse instead of copying:

- Move `readCapped` out of `electron/features/usageFetch.ts` into `electron/features/httpBody.ts` (cap as a parameter); both fetchers import it.
- Move `nextRunAt` / `isRunDue` out of `usageCore.ts` into `electron/features/scheduleCore.ts` taking the interval in ms; usage and news both call it. Their tests move with them.
- `healLink`, `openExternalHttps`, `supersededError`, `emit`, `v.*`, `openCollection`, `line`/`oneOf`/`isObject` heal helpers.

Dev stand-in (unpackaged only): `APP_NEWS_FIXTURES=<dir>` makes `newsFetch` read `<dir>/<hostname>` instead of the network, so captures and e2e are deterministic. Fixtures live in `tests/fixtures/news/`.

## IPC (`shared/ipc/news.ts`, `electron/ipc/news.ts`)

`news:sources`, `news:source-create`, `news:source-update`, `news:source-remove`, `news:source-test` (a healed draft; returns up to 5 parsed items or an owner-readable error; stores nothing), `news:presets`, `news:items`, `news:refresh` (id or null), `news:refresh-state`, `news:open` (item id), `news:mark-seen`, and the pushes `news:sources-changed`, `news:items-changed`, `news:refresh-state-changed`. Only create, update and test carry a URL, inside a healed patch.

Settings: `newsRefreshMinutes` and `newsStrip` (boolean, default true) in `shared/settings.ts`.

## Renderer

- `renderer/hooks/useNews.ts`: `useNewsSources`, `useNewsItems`, `useNewsRefreshState` as `pushStore`s (pattern: `useServices.ts`).
- `renderer/apps/resources/news/`:
  - `NewsSection.tsx`: a full-width `MosaicCell` on the Resources page with a kind `Segmented`, a source `Dropdown`, Refresh, "Sources", and the item list.
  - `NewsItemRow.tsx`: the one item row (kind badge with tone, title as a button, source, relative time, a "new" mark); `compact` for the preview.
  - `NewsPreview.tsx`: a `MosaicCell` with the top 5 items and "Open news". The dashboard renders it in the Recent / Resources row (three cells of span 4, stacked when narrow).
  - `NewsSourcesDialog.tsx` (presets as switches, own sources with Edit, last error per source) and `NewsSourceDialog.tsx` (`FormDialog`; fields change with the kind; Test shows what was found).
  - `news.css`, and the pure `newsModel.ts` (filter, order with open incidents first, strip items, kind tone, `newsAttention`) and `newsSourceDraft.ts`.
- `renderer/components/common/NewsStrip.tsx` + `newsStripModel.ts` + `styles/newsStrip.css` + a styleguide entry. Generic props (items with `tone`, `label`, `text`; `onOpen`).
  - Rendered by `AppShell` between the title bar and the content; hidden when the setting is off or there are no items.
  - A fixed lead block names the state ("Incident" in danger with the hazard band when one is open, else "News"); the track scrolls at a constant speed derived from its width.
  - Motion: this is the one stated exception to "motion only answers an action". It pauses on hover and focus, has a pause button, and under `prefers-reduced-motion` it does not move (a static, horizontally scrollable row).
  - Visual pass follows the frontend-design guidance inside the existing token system: tokens only, 2 px radii, sentence-case copy. The strip is the one bold element; the section and preview stay quiet.
- Attention and badges: `newsAttention` rows (kind `news`, danger, one per source with an open incident) appended in `useAttention.ts`; `navBadges.ts` adds open incidents to the Resources count. `statusLine` does not count them.
- Commands in `renderer/apps/resources/index.ts`: `resources.refresh-news`, `resources.add-news-source` (palette only).
- Settings: the strip switch and the refresh interval; `DataSection.tsx` text names news sources.

## Build order, team and commits

Large team, about 13 subagents (Fable session: Opus for the guard, Sonnet for implementation, Haiku for docs), three waves. About 10 commits on `feat/news-feed`, each passing `pnpm typecheck && pnpm test`, subjects `[<session-slug>] <Area>: ...`.

**Wave 0 (primary agent, no subagents)**

1. Write the design to `docs/superpowers/specs/2026-12-14-news-feed-design.md` from this plan. *Commit: Docs.*
2. Contracts everyone builds against: `shared/news/` types, heal and limits with tests, `shared/ipc/news.ts`, the two settings keys, `useNews.ts`, both dependencies added. *Commit: Shared.*

**Wave 1 (8 in parallel, disjoint files)**

| # | Model | Assignment | Owns |
| --- | --- | --- | --- |
| 1 | Sonnet | Migration, mapper, sources store, items store, tests | `electron/store/**` news files, `tests/store/` |
| 2 | Opus | Guard, fetch, `httpBody.ts` extraction, tests | `newsGuard.ts`, `newsFetch.ts`, `usageFetch.ts` |
| 3 | Sonnet | RSS and JSON adapters, tests | `adapters/rss.ts`, `json.ts` |
| 4 | Sonnet | API and scrape adapters, tests | `adapters/api.ts`, `scrape.ts` |
| 5 | Sonnet | `newsCore.ts`, `scheduleCore.ts` extraction, tests | those files, `usageCore.ts` |
| 6 | Sonnet | Verify preset URLs, write `presets.ts`, save fixtures | `shared/news/presets.ts`, `tests/fixtures/news/` |
| 7 | Sonnet | `NewsStrip` component, model, CSS, styleguide entry, tests | `components/common/NewsStrip*`, its entry |
| 8 | Sonnet | `newsModel.ts`, `newsSourceDraft.ts`, tests | those files |

*Commits: Store; Main (guard and fetch); Main (adapters and core); Components (NewsStrip).*

**Wave 2 (3 in parallel)**

| # | Model | Assignment | Owns |
| --- | --- | --- | --- |
| 9 | Sonnet | `newsRun.ts`, `news.ts`, handlers, `main.ts` wiring, export/import/reset, fixture stand-in | `electron/features/news/news*.ts`, `electron/ipc/news.ts`, `dataTransfer.ts`, `bundle.ts` |
| 10 | Sonnet | News section, item row, both dialogs, Resources wiring, commands | `renderer/apps/resources/**` |
| 11 | Sonnet | Preview on the dashboard, attention, badges, strip in the shell, settings UI | `renderer/apps/dashboard/**`, `renderer/shell/**`, `renderer/settings/**` |

*Commits: Main (run and IPC); Resources (News section); Dashboard and Shell (preview, strip, attention).*

**Wave 3 (2 in parallel, then the primary agent)**

| # | Model | Assignment |
| --- | --- | --- |
| 12 | Sonnet | Independent review of the fetch path and the new channels against the security model (given the code, not this plan's conclusions) |
| 13 | Haiku | `CLAUDE.md`, `docs/guides/add-a-news-source-type.md`, `CHANGELOG.md`, `THIRD_PARTY_NOTICES.md` |

The primary agent fixes review findings, adds an e2e spec (`e2e/news.spec.ts`, fixtures only) and runs the captures. *Commits: fixes if any; Docs.*

## Verification

- `pnpm typecheck && pnpm test` after every commit, exit status checked directly.
- Unit tests: each adapter on saved fixtures (RSS 2.0, Atom, Statuspage JSON, a scraped page, malformed input); the guard (private ranges, IP literals, credentials, ports, v4-mapped v6); `newsCore` merge and retention; `newsModel` order and attention; `navBadges`; the strip model; heal tests for the source record; the migration on `:memory:`; `styleguideCoverage`.
- Captures through `node scripts/capture.mjs` with `APP_NEWS_FIXTURES` set (never on the desktop):
  - Resources page with the News section, after `news:source-create` and `news:refresh` from `--eval`.
  - Dashboard with the preview and an incident row in Needs attention.
  - The strip on the Projects and Tasks screens, dark and `--seed-light`.
  - The `NewsStrip` styleguide sheet.
  - The source dialog with a Test result.
- One live check per source type against a real preset (run by hand in a capture, not in tests), and one refused address (`https://127.0.0.1/`, a host resolving to a private range) to confirm the owner-readable error.
- `pnpm test:e2e` including the new spec, and `pnpm build:release` to confirm the release check still passes.
- Not verifiable here, to be listed under Known gaps: the strip with a real pointer, long-running schedule behaviour, sites that block automated requests, and selector drift on scraped pages.

## As built

Where the build differs from the design above. The code wins.

- **Redirects are refused, not followed.** Electron 45's `net.fetch` rejects a redirect under `redirect: "manual"` and never shows the target, so a hand-checked hop is not possible through it. The owner reads "This address redirects; use the final address." `NEWS_MAX_REDIRECTS` is unused.
- **Parsing runs in a worker thread** (`newsParse.ts`, `newsParseWorker.ts`), with a 5 s deadline and a memory limit. The design had the adapters called directly; a review showed the HTML parser taking minutes on a few hundred KB of unclosed tags, which would have frozen the main process.
- **No `news:presets` channel.** The page imports `NEWS_PRESETS` from `shared/news/presets.ts`.
- **An adapter makes one to three requests** (`requests()` and `parse(bodies)`), because a Statuspage source reads incidents and maintenance. Only the first has to succeed.
- **The guard is stricter than listed**: more refused name endings (`localdomain`, `home`, `arpa`, `corp`, `intranet`, `private`, `test`, `invalid`, `example`, `onion`), every numeric host form, and IPv6 as an allowlist of `2000::/3` less its special ranges. The request goes to the parsed address, not the text as written.
- **`newsRefreshMinutes` is 0 or 5 to 1440**, not 0 to 1440.
- **Open incidents.** Only an adapter that knows the state (Statuspage) can report an open incident; a keyword match on a plain feed sets the kind and no state. An open item missing from a later answer becomes resolved. Open items are kept past the 90 days.
- **The feed shows enabled sources only**, so an incident on a source that was switched off stops raising attention.
- **The seen time** is set after the News section has been at least half visible for 1.5 s with something new, not on opening the screen.
- **Attention order.** News rows sit with the danger rows, after missing folders and the overdue-task row.
- **The catalogue has 20 presets.** Cloudflare's changelog feed (10 MB) is over the 2 MB cap and was left out; Stripe, Railway, Fly.io, Supabase and OpenAI did not meet the Statuspage rules at build time.
- **`node-html-parser` is pinned to 9.0.10**, the newest release that met pnpm's release-age policy.
- **The strip lives in the footer**, filling the space left of the title block at the footer's height, not in a row between the title bar and the content (a later layout change; the shell's grid keeps three rows).
- **Settings has its own News section** (strip switch, refresh interval); the usage refresh interval has no settings UI to sit beside.
- **Import** empties the item cache when the file holds news sources. Editing a preset source's address, API or field map clears its preset id.
- **A new API or kind needs a migration**, because migration 005 names the kinds and APIs in CHECK constraints (`docs/guides/add-a-news-source-type.md`).
- **The team** was 13 subagents in three waves as planned; the e2e spec and the review fixes were done by the coordinating session.

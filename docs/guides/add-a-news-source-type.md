# Add a news source type or preset

A news source is one feed, API or page that main reads for the News section (`docs/superpowers/specs/2026-12-14-news-feed-design.md` is the design). There are three things to add, and they differ in size:

- **a preset**: one entry in the built-in catalogue, using a kind and API that already exist (`shared/news/presets.ts`);
- **a new API provider** inside the `api` kind: one entry in the provider table (`electron/features/news/adapters/api.ts`);
- **a new kind**: a whole new way of reading a source, with its own adapter (`electron/features/news/adapters/`).

Every case that adds a value the database checks (a kind, an API, an item kind) also needs a new migration. Migration 005 fixes those lists in SQL `CHECK` constraints, and SQLite cannot change a `CHECK` in place.

Example names: a new API provider `status-cloud`, a new kind `csv`.

## Files to touch

| Case | File | What |
| --- | --- | --- |
| all | `shared/news/presets.ts` | the catalogue entry (optional for a provider or kind; see the preset steps) |
| all | `tests/fixtures/news/` | the saved answer of each request the preset makes, named by `fixtureName` |
| all | `tests/news/presets.test.ts`, `tests/main/newsPresetFixtures.test.ts` | run by the test suite; they check the preset and its fixture |
| provider | `shared/news/sources.ts` | the id in `NEWS_APIS` and its label in `NEWS_API_LABELS` |
| provider | `electron/features/news/adapters/api.ts` | one entry in `API_PROVIDERS` |
| provider, kind | `electron/store/migrations/006_<name>.ts`, `electron/store/migrations/index.ts` | a new migration rebuilding the table whose `CHECK` changes |
| provider | `renderer/apps/resources/news/newsSourceDraft.ts` | `urlLabel`, when the address is not a site or repository address |
| provider | `tests/main/newsAdapters.api.test.ts` | the new provider on a fixture |
| kind | `shared/news/sources.ts` | `NEWS_SOURCE_KINDS`, `NEWS_SOURCE_KIND_LABELS`, and the heal and patch rules for the kind |
| kind | `electron/features/news/adapters/<kind>.ts` | the adapter (the `NewsAdapter` contract in `adapters/types.ts`) |
| kind | `electron/features/news/adapters/index.ts` | one entry in `ADAPTERS` (a missing entry is a type error) |
| kind | `renderer/apps/resources/news/newsSourceDraft.ts` | `fieldsFor`, `urlLabel` and `draftErrors` for the kind |
| kind | `tests/main/newsAdapters.<kind>.test.ts`, `tests/news/sources.test.ts`, `tests/apps/newsSourceDraft.test.ts` | the adapter on a fixture, the heal rules, the form rules |

The Resources form builds its kind picker from `NEWS_SOURCE_KINDS`, its API picker from `NEWS_APIS` and its item kind picker from `NEWS_ITEM_KIND_LABELS`, so a new value shows there without a change to the dialog.

## Steps: a preset

1. Check that the address answers without a redirect. The guard refuses redirects, so a redirecting address will fail in the app:
   ```bash
   curl -sS -o /dev/null -w "%{http_code} [%{redirect_url}]\n" "https://status.example.com/"
   ```
   The result must be `200 []`. A Statuspage site needs both `/api/v2/incidents.json` and `/api/v2/scheduled-maintenances.json` (the second may be missing; the adapter then reads incidents alone). A GitHub releases preset needs `https://api.github.com/repos/<owner>/<repo>/releases?per_page=30`.
2. Save each answer as a fixture. The name is `fixtureName(url)`: the host and path, every `/` as `_`, a trailing `_` removed, the query ignored. `https://www.githubstatus.com/api/v2/incidents.json` becomes `www.githubstatus.com_api_v2_incidents.json`. Keep the newest four entries and cut long bodies to about 500 characters, as `tests/fixtures/news/README.md` describes, and keep the file valid JSON or XML.
3. Add the entry to `NEWS_PRESETS` in `shared/news/presets.ts`:
   ```ts
   { id: "status-example", group: "Status", name: "Example status", about: "Incidents and maintenance on Example.",
     kind: "api", url: "https://status.example.com/", itemKind: "auto", api: "statuspage",
     itemsAt: "", titleAt: "", linkAt: "", dateAt: "", summaryAt: "" },
   ```
   The `id` is lower-case kebab-case and unique; it is stored in every source switched on from the entry. `api` is set exactly when `kind` is `api`. `itemKind` is `auto` for a status page and the kind of the items for a feed (`release` for releases, `announcement` for a changelog).
4. Run `pnpm test`. `tests/news/presets.test.ts` checks the id, the address and the fixture names; `tests/main/newsPresetFixtures.test.ts` runs the preset through its adapter and the core on the fixture and expects items.

A preset is copied into a source when it is switched on (`presetFields`). Changing an entry later does not change a source that is already on, so a fixed address needs a new source or a change made by the owner.

## Steps: a new API provider (inside `api`)

1. `shared/news/sources.ts`: add the id to `NEWS_APIS` and its label to `NEWS_API_LABELS` (the `Record` type makes the label required).
2. `electron/features/news/adapters/api.ts`: add the provider to `API_PROVIDERS`. A provider has `requests(source)`, which returns one to three `NewsRequest`s, and `parse(bodies, source, now)`, which returns `RawNewsItem`s. Throw `NewsParseError` with an owner-readable sentence when the answer is not what the service sends, skip entries that are odd, and cut text with `cut`. The URL it builds is the request; there is no host list for news, so the guard's public-address rule is the only limit.
3. Migration: a new file `electron/store/migrations/006_<name>.ts` that rebuilds `news_sources` with the new value in its `api` `CHECK`, and an entry in `migrations/index.ts`. Without it the insert fails with a `CHECK` error. See the rebuild below.
4. `newsSourceDraft.ts`: `urlLabel(kind, api)` names the address field. Add a line for the new API when its address is not a site or a repository.
5. Tests: add a case to `tests/main/newsAdapters.api.test.ts` on a fixture, as the Statuspage and GitHub cases do.
6. A preset is optional (see above).

## Steps: a new kind

1. `shared/news/sources.ts`: add the value to `NEWS_SOURCE_KINDS` and its label to `NEWS_SOURCE_KIND_LABELS`. Then decide what the kind keeps: `healNewsSource` keeps the field map only for the kinds that `usesMap` lists (`json` and `scrape` today), and `api` only for the `api` kind. `newsSourcePatchProblem` says what the kind cannot work without, as it does for `api`, `scrape` and `json`.
2. Adapter: `electron/features/news/adapters/<kind>.ts` exports a `NewsAdapter` (`adapters/types.ts`):
   - `kind`: the same value as step 1;
   - `requests(source)`: at most `MAX_REQUESTS` (3) `NewsRequest`s, each with a `url` and `headers` without credentials;
   - `parse(bodies, source, now)`: at most `MAX_RAW_ITEMS` (100) items, in the source's order. Skip entries that are not usable; throw `NewsParseError` when the whole answer is not this kind.
   The adapter is pure: no `electron`, no network. `newsCore.ts` and `newsRun.ts` do the rest. Model it on `adapters/rss.ts` (a feed) or `adapters/json.ts` (a JSON answer through paths).
3. `electron/features/news/adapters/index.ts`: add `<kind>: <kind>Adapter` to `ADAPTERS`.
4. Migration: `006_<name>.ts` rebuilds `news_sources` with the new kind in its `kind` `CHECK`. Also add any new item kind to the `CHECK` on `news_items.kind` and `news_sources.item_kind`, in the same rebuild.
5. `renderer/apps/resources/news/newsSourceDraft.ts`: `fieldsFor(kind)` returns the field-map inputs for the kind (none for `rss` and `api`; a list for `json` and `scrape`); `urlLabel` names the address; `draftErrors` says what the form must have before it can be saved, matching `newsSourcePatchProblem`.
6. Tests: `tests/main/newsAdapters.<kind>.test.ts` on a saved answer (model it on `newsAdapters.json.test.ts`); `tests/news/sources.test.ts` for the heal and the requirements; `tests/apps/newsSourceDraft.test.ts` for the form.

## The rebuild (migration)

SQLite cannot change a `CHECK` on an existing column, so the migration rebuilds the table. Migrations run inside a transaction, and foreign keys stay on, so `PRAGMA foreign_keys` cannot be switched off here. Dropping `news_sources` while `news_items` still refers to it would delete the items through `ON DELETE CASCADE`. The rebuild therefore drops the cache first; it refills at the next refresh.

```ts
// electron/store/migrations/006_news_kinds.ts (a sketch; copy the columns of 005 exactly, with the new CHECK)
import type { Migration } from "./index";

const sql = `
CREATE TABLE news_sources_next ( ...columns of news_sources in 005, with the new CHECK... );
INSERT INTO news_sources_next (id, created_at, updated_at, position, name, kind, url, preset, enabled, item_kind, api,
  items_at, title_at, link_at, date_at, summary_at, last_error, last_fetched_at)
  SELECT id, created_at, updated_at, position, name, kind, url, preset, enabled, item_kind, api,
  items_at, title_at, link_at, date_at, summary_at, last_error, last_fetched_at FROM news_sources;
DROP TABLE news_items;
DROP TABLE news_sources;
ALTER TABLE news_sources_next RENAME TO news_sources;
CREATE TABLE news_items ( ...columns of news_items in 005... );
CREATE INDEX news_items_published ON news_items(published_at DESC);
CREATE INDEX news_items_source ON news_items(source_id);
`;

export const NEWS_KINDS: Migration = { version: 6, name: "news_kinds", sql };
```

List the columns explicitly in the copy; do not use `SELECT *`. Never edit `005_news.ts`, which has shipped. Test the migration on `:memory:` as `tests/store/news.test.ts` does: a source of the old kinds survives, and a source of the new value can be written.

## Rules

- Never let the page choose an address that main has not checked. Every new kind or provider goes through the same guard (`newsGuard.ts`, `newsFetch.ts`); the adapter only builds the requests.
- Adapters never throw on a single odd entry; they skip it. A wrong answer as a whole is a `NewsParseError` with a sentence the owner can read.
- Text is plain: the adapter may return markup, and `newsCore.ts` strips it. Do not return HTML to the page.
- A new kind needs no change to the page's list of kinds beyond `NEWS_SOURCE_KINDS`, `NEWS_SOURCE_KIND_LABELS` and `newsSourceDraft.ts`.
- A value the database checks needs a migration, even when the heal accepts it. The heal and the `CHECK` must agree.

## Checklist

- [ ] `pnpm typecheck && pnpm test` (check the exit status itself)
- [ ] every fixture named by `fixtureName` exists and parses (`tests/main/newsPresetFixtures.test.ts`)
- [ ] a new migration applies to a database that already has sources (`tests/store/news.test.ts` on `:memory:`)
- [ ] `news:source-test` with the new kind or provider returns items, in a capture run with `APP_NEWS_FIXTURES` set
- [ ] the source dialog shows the new kind or API, and Test shows what it finds
- [ ] Settings > Data: export contains `news-sources` and no news items

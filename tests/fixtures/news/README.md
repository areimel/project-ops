# News fixtures

Real answers from the news presets' endpoints (`shared/news/presets.ts`), fetched on 2026-12-14 and trimmed to the
newest 4 entries (long bodies cut to about 500 characters; the GitHub release answers also lose `author`, `assets` and
`reactions`). They are still valid JSON or XML. Tests read them instead of the network.

Naming: `fixtureName(url)` is the request's hostname plus pathname with every `/` replaced by `_` and a trailing `_`
stripped; the query is ignored. Example: `https://www.githubstatus.com/api/v2/incidents.json` is
`www.githubstatus.com_api_v2_incidents.json`.

Edited by hand: the newest incident in `www.githubstatus.com_api_v2_incidents.json` ("Incident with Webhooks") was made
unresolved (`status` "investigating", `resolved_at` null, created 2026-12-14T08:30:00Z, one update) so screenshots
have an open incident. Every other file is as the service sent it, apart from the trimming.

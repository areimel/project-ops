# AI integration: profiles, Chat screen, News Agent, plugin API

Date: 2026-12-22. Status: approved.

**Approaches considered for the chat UI:** `useChat` with the app's own components (matches every theme, no second styling system), or Tailwind with Vercel's AI Elements copied in (picked, the owner's choice: least UI to write, fenced into the chat folder with the theme tokens mapped onto shadcn's colour names). **For where model calls run:** in the page (refused: the page has no network by design) or in main with chunks over IPC (picked).

## Context

Project Ops has no AI today. The owner wants an AI layer as a core feature that can be switched on and off and configured in Settings, built on Vercel's AI SDK so one code path serves local open-source models (Qwen, DeepSeek on the `homelab` machine over Tailscale) and hosted providers (Anthropic, OpenAI, Google, OpenRouter). Several saved **connection profiles** can be assigned to different jobs. On top of it come task modules. The first is a research-style **AI News Agent** (relevance, importance, summaries, article research, a daily report). A **Chat screen** in the sidebar doubles as the place to build and test the integration. Plugins get the same AI through `ctx.ai`, and a README explains how to build on it.

Decisions the owner made:
- **Homelab server:** Unsloth Studio. It serves an OpenAI-compatible API at `http://homelab:8000/v1` with a `sk-unsloth-…` bearer key, created in Studio under Settings > API.
- **Research:** the agent reads the story's linked article plus related feed items. No web search in v1.
- **Agent runs:** triage after each news refresh, one daily report, research on demand.
- **Chat UI:** add Tailwind and copy in Vercel's AI Elements.

My calls (say so if you disagree):
- **Chat is read-only in v1** and its conversations are saved in the database.
- **`ctx.ai` has no per-plugin permission.** A code plugin already has the page's full trust.
- **One provider package covers OpenRouter, DeepSeek, Ollama and Unsloth.** They all go through `@ai-sdk/openai-compatible` with a preset base address each, so there is no separate OpenRouter package.
- **The three features default to off.** They send owner data to a provider, so the owner switches them on.
- **AI Elements' lucide icons are swapped for the app's `Icon`.** The Pixelarticons-only rule stays.
- **Chats, assessments and reports are not exported.** Profiles are exported, without their keys.

## Approach

**All model calls run in main.** The page keeps `connect-src 'none'` and receives streamed chunks over IPC. API keys are write-only and encrypted, as service tokens are.

### Shared (`shared/ai/`, pure)
- `profiles.ts`: the profile record.
  - Fields: `name`, `provider` (`openai-compatible | anthropic | openai | google`, fixed after create), `preset` (`unsloth`, `ollama`, `openrouter`, `deepseek`, `lmstudio` or ""), `baseUrl`, `model`, `temperature`, `maxOutputTokens`.
  - Also: `AI_LIMITS` (20 profiles), heal, patch heal, `aiProfilePatchProblem`, and a view that carries `hasKey` only.
  - `AI_PRESETS` is the fixed table of base addresses.
- `address.ts`: `aiAddressProblem(url)`. http or https, no credentials, at most 2048 characters. Plain http is allowed only for a private, loopback, CGNAT (Tailscale) or single-label host, so a key never crosses the internet in clear. It reuses the range checks in `electron/features/news/newsGuard.ts`, moved to `shared/` if needed.
- `roles.ts`: `AI_ROLES` (`chat`, `news-triage`, `news-report`, `news-research`, `plugins`) and `resolveProfile(role, roles, defaultId, profiles)`.
- `chat.ts`, `newsAgent.ts`: conversation and message views; `NewsAssessment` (`relevance` 0 to 100, `importance` `alert | notable | routine | noise`, `reason`, `summary`); `NewsReport`.
- `shared/features.ts`: `ai` (stable, default off), `ai-chat` (needs `ai`), `ai-news` (needs `ai` and `news`).
- `shared/settings.ts`: `aiDefaultProfile`, `aiRoles`, `aiNewsInterests` (free text, 1000 characters), `aiNewsReportHour` (0 to 23, default 7), `aiNewsTriage` (default on).
- `shared/ipc/ai.ts`: the `ai:*` channels listed below.

### Store (`007_ai` migration)
- `ai_profiles`: a collection (`openCollection`, mapper in `electron/store/mappers/`), exported without keys.
- `ai_profile_keys`: one cipher per profile, `ON DELETE CASCADE`. The encrypt, decrypt and keyring logic of `electron/store/tokens.ts` moves into a small `secretRows(table, idColumn)` helper that both token stores use. It is the same rule, so it gets one home.
- `ai_conversations` and `ai_messages`: plain SQL, capped at 200 conversations.
- `news_assessments`: keyed by news item id, cascades with `news_items`.
- `ai_reports`: one per local day, 30 kept.
- Reset clears all of these. An import replaces profiles and leaves keys to be entered again.

### Main (`electron/features/ai/`)
- `aiModels.ts`: the only file that imports provider packages. `modelFor(profile, key)`.
- `aiFetch.ts`: the fetch handed to every provider. It uses `net.fetch` with `redirect: "error"`, no credentials, checks the address before each request, and logs the host only.
- `aiRun.ts`: `generate`, `stream` and `object` wrappers. One abort registry, at most 3 concurrent calls, owner-readable errors (`aiErrorText`: 401, 404 model, 429, timeout, unreachable), `shutdownAi`, `invalidateAi`.
- `aiCore.ts`: the pure part.
- `aiFake.ts`: `APP_AI_FAKE=1` (unpackaged builds only) swaps in the SDK's mock model, so captures and e2e need no provider.
- `profiles.ts`: list, create, update, remove, set key, test (a one-token generate).
- `modules/`: one folder per task module, each `{ id, role, run }`. The README documents this shape.
  - `chat/`: `chat.ts` (`streamText` to UI message chunks, pushed as `ai:chat-chunk`), `chatTools.ts`, `chatStore.ts`.
    - The tools are read-only and built with zod: `list_projects`, `get_project`, `list_tasks`, `list_news`, `list_services`.
    - They return views only. No real path and no token leaves main.
  - `newsAgent/`:
    - `newsAgentCore.ts` (pure): pick unassessed items, batches of 20, clamp and parse the output, the report-day rule, the relevance context.
    - `prompts.ts`: research style. Answer first, sectioned, numbered citations, no chat filler.
    - `triage.ts`: `generateObject`, hooked after `newsRun` refresh.
    - `report.ts`: the daily report through `scheduleCore.ts`. It cites item ids.
    - `research.ts`: fetches the item's link through `newsFetch.ts`, extracts text in the existing parse worker (capped), and streams a brief.
- **Relevance context:** the owner's stack ids, service providers and `aiNewsInterests`.

### IPC (`ai:*`; `electron/ipc/ai.ts`)
- **Profiles:** `ai:profiles`, `ai:profile-create`, `ai:profile-update`, `ai:profile-remove`, `ai:profile-set-key`, `ai:profile-test`, and the push `ai:profiles-changed`.
- **Chat:** `ai:chat-send`, `ai:chat-stop`, `ai:conversations`, `ai:conversation-get`, `ai:conversation-rename`, `ai:conversation-remove`, `ai:chat-open-link` (message id and link index; main looks the address up and uses `openExternalHttps`), and the push `ai:chat-chunk`.
- **News agent:** `ai:news-assessments`, `ai:news-report`, `ai:news-report-run`, `ai:news-research`, `ai:news-research-stop`, and their pushes.
- **Generic (plugins):** `ai:generate`, `ai:stream-start`, `ai:stream-stop`, and the push `ai:stream-chunk`. They take a role or a profile id, and prompts are capped at 200 KB.
- **The one new rule exception:** a healed profile patch may carry a base address. It is checked again before every request.

### Renderer
- **Tailwind, fenced in.**
  - `@tailwindcss/vite`, with `renderer/apps/chat/tailwind.css` importing only Tailwind's theme and utilities layers. There is no preflight, so the rest of the app is untouched.
  - `@source` is limited to the chat folders.
  - An `@theme inline` block maps shadcn's colour names to the app's tokens (`--color-background: var(--bg)` and so on, radius 2 px). Every theme still applies and no raw hex is added.
- **AI Elements** are copied with the `ai-elements` CLI into `renderer/apps/chat/elements/`: conversation, message, prompt-input, response, reasoning, tool, sources, suggestion, and the shadcn primitives they need.
- **Chat screen** (`renderer/apps/chat/`): id `chat`, feature `ai-chat`, added to `BASE_APPS` after `resources`.
  - `ChatApp.tsx`, `ConversationList.tsx`, `ChatThread.tsx`, `chatModel.ts` (pure), `useChatProfile.ts`.
  - `ipcTransport.ts`: a `ChatTransport` whose `sendMessages` wraps `ai:chat-chunk` pushes in a `ReadableStream`, and whose abort calls `ai:chat-stop`.
  - `useChat` from `@ai-sdk/react` owns the chat state.
  - It has a profile picker, a stop button and an empty state with suggestions. With no profile it shows "Add a profile" linking to Settings > AI.
- **Settings > AI** (`renderer/settings/AiSection.tsx`, page id `ai`, shown while `ai` is on; deep link `settings/ai`):
  - the profile list, and `AiProfileDialog` (a `FormDialog`: preset, name, address, model, key, Test);
  - a profile per role;
  - the News Agent block (triage switch, interests, report hour);
  - a note on what is sent to a provider.
  - `TokenField` moves from `renderer/apps/resources/` to `components/common/`, with a styleguide entry.
- **News Agent UI** (in `renderer/apps/resources/news/`, behind `ai-news`):
  - an importance badge and AI summary on `NewsItemRow`;
  - a "For you" filter that hides noise;
  - a Research button that opens a dialog with the streamed brief;
  - a Daily report panel (headlines, summaries, links opened by item id through `news:open`);
  - `alert` items join the dashboard attention rows.
- **Hooks:** `useAi.ts` (pushStores for profiles, assessments and the report).

### Plugins
`ctx.ai` in `renderer/plugins/context.ts` and `plugin-api/index.d.ts`: `available()`, `profiles()`, `generate({ prompt, system?, profile? })`, and `stream(opts, onDelta)` returning `{ done, stop }`. It is additive, so `PLUGIN_API_VERSION` stays 1; a plugin that needs it sets `minAppVersion` 0.14.0. The e2e `hello` plugin gets one AI command. `RESERVED_PLUGIN_IDS` gains `chat` and `ai`.

### Packages (checked on npm today; all current and maintained)
- **Main and page:** `ai` 7.1, `@ai-sdk/react` 4.0, `@ai-sdk/openai-compatible`, `@ai-sdk/anthropic`, `@ai-sdk/openai`, `@ai-sdk/google`, `zod` 4.
- **Chat UI:** `tailwindcss` 4.3 and `@tailwindcss/vite` (supports Vite 8), plus what AI Elements pulls in (`streamdown`, `use-stick-to-bottom`, radix primitives, `clsx`, `tailwind-merge`, `class-variance-authority`).
- The first implementation step reads the AI SDK 7 docs for the exact `ChatTransport`, `streamText` and mock-model shapes.

### Docs
- `docs/ai/README.md`: what exists, the profile and role model, the module shape, the IPC surface, `ctx.ai`, how to add a module, the fake.
- The design spec, `docs/superpowers/specs/2026-12-22-ai-integration-design.md`, written first.
- Updates to `CLAUDE.md`, `CHANGELOG.md`, `THIRD_PARTY_NOTICES.md`, `docs/guides/write-a-plugin.md`, `plugin-api/README.md` and `docs/guides/feature-flags.md`.

## Execution

**Branch:** `feat/ai-integration` from the current HEAD.

**Team:** about 17 subagents, with Opus only for the agent's prompts and core.
- **Wave 0 (me):** the spec, the dependency install, the `shared/ai` contracts, the IPC declarations and the migration, so the parallel work has fixed interfaces.
- **Wave 1 (6, Sonnet):** store and secret rows; main core (guard, fetch, models, run, fake); profiles and IPC; Settings > AI; Tailwind and the AI Elements import; `TokenField` move and styleguide entry.
- **Wave 2 (6):** chat in main; the chat screen; news agent core and prompts (Opus); news agent runs and article reading; news agent UI; plugin `ctx.ai`.
- **Wave 3 (5):** README and guides (Haiku); `CLAUDE.md`, changelog and notices (Haiku); the e2e spec `e2e/ai.spec.ts`; then three reviewers (bugs, DRY, conventions and security).

**Commits:** about 11 checkpoints, each passing `pnpm typecheck && pnpm test`: spec; packages and Tailwind; shared and store; main core and profiles; Settings > AI; chat in main; chat screen; news agent in main; news agent UI; plugin API; docs and e2e. Push and a pull request are asked about at the end.

## Verification

- `pnpm typecheck && pnpm test`, with new tests for: profile heal and patch, the address rule, role resolution, `newsAgentCore`, `aiCore`, `chatModel`, the store tables on `:memory:`, features, the settings pages model, and the plugin API typings.
- `pnpm build:release`, to confirm the CSP is unchanged and the bundle check passes.
- Captures through `scripts/capture.mjs` with `APP_AI_FAKE=1` and `APP_NEWS_FIXTURES`: Settings > AI; the Chat screen mid-answer, in dark and light and one plugin theme (to prove the token bridge); the News section with badges and the daily report.
- `pnpm test:e2e e2e/ai.spec.ts` on the fake: create a profile, chat and see a streamed answer saved across a restart, triage after a refresh, a report, `hello`'s AI command, and the features off hiding everything.
- **Live:** you create an `sk-unsloth-…` key in Unsloth Studio and enter it in Settings > AI with the Unsloth preset. Then Test, a chat turn and a triage run go against `homelab`. I never see the key.
- **Known gaps to record:** hosted providers are untested without keys, and local models may be weak at tool calls and structured output (triage falls back to plain-text parsing).

## As built

The code wins. Where it differs from the design above:

- **Channels.** Added: `ai:news-research-sources` (the numbers a brief cites), `ai:news-triage-run`, `ai:news-state` with its push, `ai:conversation-create` and `ai:conversations-changed`. `ai:news-research-stop` was not needed: `ai:stream-stop` stops any text stream. The stream push is `ai:stream-event`, not `ai:stream-chunk`.
- **Files.** A module is a folder of plain exported functions, with no `{ id, role, run }` object. The chat store is `store/aiChat.ts` and `aiChatCore.ts`; the news agent's runs are `triageRun.ts`, `reportRun.ts` and `researchRun.ts`; `ai:generate` and the shared text stream are `text.ts`.
- **Address rule.** `shared/ai/address.ts` has its own host checks; nothing was moved out of `newsGuard.ts`.
- **Chat tools.** A sixth tool, `app_overview`.
- **Report schedule.** Its own timer (first check after 90 s, then every minute), not `scheduleCore.ts`. A day with no report gets one at the first check after the report hour, so switching the agent on late in the day writes one at once. A failed model call gives a report written without a model, and a day with nothing to report calls none.
- **Research.** The linked article has its source number whether or not it could be read, so the page can list the sources before the fetch.
- **Owner context.** Also the hosting and services in projects' site details, the tracked services' names and the news sources that are on. Project categories are left out on purpose: a new project's category is a folder name, often a client's.
- **AI Elements** were fetched from the registry as JSON, not with the CLI. The registry has no `response` component, so `response.tsx` is the app's own.
- **Packages.** `unified`, `remark-parse`, `remark-gfm`, `remark-rehype` and `remend` are direct dependencies, so main counts a message's links with what the page draws them with. `streamdown` is held at `~2.8.3` and `remend` at `1.5.2`.
- **Not done:** no real model has been called, only `APP_AI_FAKE` (`e2e/ai.spec.ts` runs on it).

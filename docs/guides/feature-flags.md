# Feature flags

A feature flag is an entry in one list, `FEATURES` in `shared/features.ts`. It gives a part of the app a switch in Settings > Features. A feature that is off is hidden and idle: its screen, its pieces on other screens and its background work go, and its data stays. This guide covers the entry, the two stages, where a flag is read, and how to retire one.

## The entry

```ts
{ id: "news", name: "News", description: "Status and release news from the sources you pick.",
  stage: "stable", default: true, dependsOn: ["resources"] }
```

| Field | Meaning |
| --- | --- |
| `id` | A `FeatureId` (the union type in the same file). It is also the key in the `features` setting. |
| `name`, `description` | Shown in Settings > Features. Sentence case. |
| `stage` | `stable` or `experimental`. |
| `default` | Whether the feature is on when the owner has not chosen. |
| `dependsOn` | Ids that must be on as well. A feature whose dependency is off is off, and its switch is disabled with "Needs <name>". |
| `owner`, `removeBy` | Experimental only: who answers for the flag, and a `YYYY-MM-DD` date. |

The features now: `tasks`, `resources`, `news` (needs `resources`) and `usage` (Usage meters, needs `resources`) are stable and on by default. `ai`, `ai-chat` (needs `ai`) and `ai-news` (needs `ai` and `news`) are stable and off by default, because they send the owner's data to a model provider. `community-plugins` is experimental and off by default (owner Alec Reimel, remove by 2027-06-30). The Dashboard and Projects screens have no flag and are always on.

## Stable and experimental

A **stable** feature is part of the app. Its switch is a convenience: the owner can hide a part they do not use. It has no `owner` and no `removeBy`.

An **experimental** feature is new, and may change or go away. Settings > Features lists it in its own Experimental group with a badge. It must have an `owner` and a `removeBy` date, and `tests/features.test.ts` fails once the date has passed (until the end of that day, UTC). The failure message says to promote the flag to stable or delete it. That is the point of the date: an experimental flag does not stay for ever.

## How the setting is stored

The `features` setting holds only the owner's overrides, a map of id to boolean. `{}` means every default. `healFeatures` keeps known ids with boolean values and drops the rest, so an id that has been removed from `FEATURES` disappears from a stored setting the next time it is healed. `withFeature` (in `renderer/utils/featureGate.ts`) drops a key when the new value equals the default.

`isFeatureOn(id, overrides)` is the only decision point: the override or the default, and every feature in `dependsOn` must be on too. A dependency cycle counts as off. Never read the `features` setting any other way, and never add an environment override; a capture or a test sets the `features` setting, so main and the page always agree.

## Gating in the page

- `useFeature(id)` (`renderer/hooks/useFeatures.ts`) returns whether one feature is on. `useFeatureFlags()` returns `tasks`, `resources`, `news` and `usage` in one object (the AI features are read with `useFeature`), for a component that gates several parts. `useFeatureOverrides()` is what Settings > Features uses to set one.
- A screen is gated by `AppDefinition.feature` (`renderer/apps/types.ts`). The app registry leaves out a screen whose feature is off, so its sidebar link, its `go.<id>` command, its menu items and the `Ctrl/Cmd+1..9` number go with it, and a deep link to it opens the first screen. A screen that is showing when its feature is switched off goes home.
- A command of an app that has its own screen can carry `feature` too (`AppCommand`); it is left out of the palette and the menu while that feature is off. The Resources commands do this for `usage` and `news`.
- A piece of another screen is gated where it is built: the dashboard's task feed and readouts, the dossier's Tasks cell, the news strip, the News section, the nav badges and the global refresh button read the flags (`useFeatureFlags`, `gateSources`).
- Put the check in the smallest component that owns the piece, and render nothing (not a hidden element) when it is off.

## Gating in main

Main reads the same function from the settings it holds. The usage and news schedules take their interval through `usageScheduleHours` and `newsScheduleMinutes` (`usageCore.ts`, `newsRunCore.ts`), which give 0 (off) while the feature, or one it depends on, is off. The AI calls go through `targetFor` (`electron/features/ai/profiles.ts`), which refuses while `ai` is off, and switching it off aborts running calls; the chat channels refuse while `ai-chat` is off, and the news agent idles and reads empty while `ai-news` is off. The community list calls refuse with "Community plugins are switched off. Turn them on in Settings > Features." when `community-plugins` is off.

## What "off" means

Off is hidden and idle. It is never a migration and never a deleted row: its tables, its IPC channels (they stay registered) and its stored data are untouched, and turning the feature on shows everything as it was. A migration must never depend on a flag. With Resources on and both News and Usage meters off, the Resources screen shows the links board alone. Turning `resources` off turns `news` and `usage` off with it, while their own choices are kept; turning `news` off turns `ai-news` off, and turning `ai` off turns `ai-chat` and `ai-news` off.

## Add a flag

1. Add the id to the `FeatureId` union and an entry to `FEATURES` in `shared/features.ts`. For an experimental one, set `owner` and a `removeBy` date.
2. Add a row to the test in `tests/features.test.ts` (the list of ids, and the defaults).
3. Gate the parts with `useFeature`, `AppDefinition.feature` or a main-side check as above. If `FeatureFlags` and `featureFlags()` in `renderer/utils/featureGate.ts` are used for the piece, add the field there.
4. Settings > Features lists the new entry by itself.

## Retire a flag

Before the `removeBy` date, or when a stable flag is no longer wanted:

- **Promote it** (the feature stays and keeps its switch as a stable one): change `stage` to `stable` and drop `owner` and `removeBy`.
- **Delete it** (the switch goes; the feature either always stays on or is dropped): remove the entry from `FEATURES` and the id from `FeatureId`, then remove every `useFeature` call, `feature` field and main-side check for it, keeping the code the flag allowed (or deleting the feature's code when it is being dropped). Old stored overrides heal away by themselves.

Update `tests/features.test.ts`, run `pnpm typecheck && pnpm test`, and add the change to `CHANGELOG.md`.

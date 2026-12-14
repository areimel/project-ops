// The built-in catalogue of news sources. The owner switches one on (news:source-create with its id); main copies
// these fields into a source record, so a later change here does not rewrite a source that is already on.
import type { NewsPreset } from "./sources";

export const NEWS_PRESETS: readonly NewsPreset[] = [];

export const findPreset = (id: string): NewsPreset | null => NEWS_PRESETS.find((p) => p.id === id) ?? null;

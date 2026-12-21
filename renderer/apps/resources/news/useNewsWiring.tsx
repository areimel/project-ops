import { useState } from "react";
import { useAttempt } from "../../../hooks/useAttempt";
import { useNewsFeed, useNewsRefreshState, useNewsSources } from "../../../hooks/useNews";
import { useCommandHandlers, useShell } from "../../../shell/ShellContext";
import type { NewsSourcePatch } from "../../../../shared/news/sources";
import { canAddNewsSource, canRefreshNews } from "./newsSectionModel";

/** The News section's dialogs (null = closed, "new", or a source id; "list" for the catalogue), its commands and its save and remove. */
export function useNewsWiring(on: boolean) {
  const api = useNewsSources();
  const feed = useNewsFeed();
  const { running } = useNewsRefreshState();
  const { confirm, toast } = useShell();
  const attempt = useAttempt();
  const [catalogue, setCatalogue] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const { sources } = api;

  useCommandHandlers(on ? {
    ...(canRefreshNews(sources, running) ? { "resources.refresh-news": () => void attempt(() => feed.refresh(null), "News refreshed") } : {}),
    ...(canAddNewsSource(sources) ? { "resources.add-news-source": () => setEditing("new") } : {}),
  } : {});

  const source = editing && editing !== "new" ? sources.find((s) => s.id === editing) ?? null : null;
  const save = async (patch: NewsSourcePatch): Promise<void> => {
    if (source) await api.update(source.id, patch);
    else await api.create(patch);
    toast("success", source ? "Saved" : "News source added");
  };
  const remove = async () => {
    if (!source) return;
    if (!(await confirm({ title: `Remove ${source.name}?`, body: "The source and its news items are deleted.", confirmLabel: "Remove", danger: true }))) return;
    setEditing(null);
    void attempt(() => api.remove(source.id), "Source removed");
  };
  return { api, catalogue, setCatalogue, editing, setEditing, source, save, remove };
}

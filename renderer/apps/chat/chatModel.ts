/** Pure logic of the Chat screen. */
import type { ChatStatus, UIMessage } from "ai/ui";
import type { ConversationDetail, ConversationView } from "../../../shared/ai/chat";
import type { AiProfileView } from "../../../shared/ai/profiles";
import { AI_REQUEST_MESSAGES } from "../../../shared/ai/request";
import { resolveProfileId, type AiRoleMap } from "../../../shared/ai/roles";
import { timeAgo } from "../../utils/timeAgo";

export const SUGGESTIONS = [
  "What needs my attention today?",
  "Which projects have uncommitted changes?",
  "Summarise my overdue tasks",
  "Any open incidents on my services?",
] as const;

export type PaneState = "loading" | "setup" | "empty" | "thread";

/** A conversation with messages is always shown, even with no profile left to answer in it. */
export function paneState(input: { loading: boolean; profilesReady: boolean; profileCount: number; messageCount: number }): PaneState {
  if (input.loading) return "loading";
  if (input.messageCount > 0) return "thread";
  if (!input.profilesReady) return "loading";
  return input.profileCount === 0 ? "setup" : "empty";
}

/** The picker's choice a shown conversation starts with: its own last one, never the previous screen's. New chat = by role. */
export const openingChoice = (detail: Pick<ConversationDetail, "profileId"> | null): string | null => detail?.profileId ?? null;

/**
 * Whether the conversation on show has left the list (reset, or removed elsewhere). `listed` is whether it was ever
 * seen in it: one just made may not be there yet. Returns the new `listed` too.
 */
export function followList(id: string | null, listed: boolean, ids: ReadonlySet<string>): { gone: boolean; listed: boolean } {
  if (id === null) return { gone: false, listed: false };
  if (ids.has(id)) return { gone: false, listed: true };
  return { gone: listed, listed };
}

export interface ConversationRow { id: string; title: string; when: string; active: boolean }

export function conversationRows(list: readonly ConversationView[], activeId: string | null, now: number): ConversationRow[] {
  return [...list]
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .map((c) => ({ id: c.id, title: c.title, when: timeAgo(c.updatedAt, now), active: c.id === activeId }));
}

const TOOL_SUBJECTS: Record<string, string> = {
  list_projects: "projects",
  get_project: "a project",
  list_tasks: "tasks",
  list_news: "the news",
  list_services: "services",
  app_overview: "an overview of the app",
};

/** "Looking up projects", "Looked up projects", "Could not look up projects", "Stopped looking up projects". */
export function toolLabel(name: string, state: string): string {
  const subject = TOOL_SUBJECTS[name] ?? name.replace(/_/g, " ");
  if (state === "output-available") return `Looked up ${subject}`;
  if (state === "output-error" || state === "output-denied") return `Could not look up ${subject}`;
  return state === "stopped" ? `Stopped looking up ${subject}` : `Looking up ${subject}`;
}

/** The tool a message part calls, or null when it is not a tool part. */
export function toolPartName(part: { type: string; toolName?: unknown }): string | null {
  if (part.type === "dynamic-tool") return typeof part.toolName === "string" ? part.toolName : "tool";
  return part.type.startsWith("tool-") ? part.type.slice("tool-".length) : null;
}

/** The profile that will answer: the owner's pick while it exists, else the chat role's. */
export function answeringProfile(
  profiles: readonly AiProfileView[], choice: string | null, roles: AiRoleMap, defaultId: string | null,
): AiProfileView | null {
  const id = choice !== null && profiles.some((p) => p.id === choice)
    ? choice
    : resolveProfileId("chat", roles, defaultId, profiles.map((p) => p.id));
  return profiles.find((p) => p.id === id) ?? null;
}

/** The picker's options; the empty value means "by role". */
export function profileOptions(
  profiles: readonly AiProfileView[], roles: AiRoleMap, defaultId: string | null,
): { value: string; label: string }[] {
  const byRole = answeringProfile(profiles, null, roles, defaultId);
  return [
    { value: "", label: byRole ? `By role (${byRole.name})` : "By role" },
    ...profiles.map((p) => ({ value: p.id, label: p.name })),
  ];
}

export function hintText(profile: AiProfileView | null): string {
  return profile
    ? `Answers come from ${profile.name} (${profile.model}). It can read your projects, tasks, news and services, and changes nothing.`
    : AI_REQUEST_MESSAGES.noProfile;
}

export const isBusy = (status: ChatStatus): boolean => status === "submitted" || status === "streaming";

export const canSend = (text: string, profile: AiProfileView | null, status: ChatStatus): boolean =>
  text.trim() !== "" && profile !== null && !isBusy(status);

/** What a screen reader is told once an answer ends; "" while one is on its way, else what was said last. */
export function answerAnnouncement(before: ChatStatus, now: ChatStatus, said: string): string {
  if (isBusy(now)) return "";
  if (!isBusy(before)) return said;
  return now === "error" ? "Answer failed" : "Answer ready";
}

/** True while an answer is on its way and nothing on screen shows that it is moving. */
export function showLoader(status: ChatStatus, messages: readonly UIMessage[]): boolean {
  if (status === "submitted") return true;
  if (status !== "streaming") return false;
  const last = messages.at(-1);
  if (!last || last.role !== "assistant") return true;
  const part = [...last.parts].reverse().find((p) => p.type !== "step-start");
  if (!part) return true;
  if (part.type === "text" || part.type === "reasoning") return part.text === "" || part.state === "done";
  // A running tool shows its own state; a finished one is followed by silence until the model speaks again.
  return toolPartName(part) !== null && "state" in part && String(part.state).startsWith("output");
}

/** Stored messages as the SDK's own; main keeps the parts as they were. */
export const toUiMessages = (detail: ConversationDetail): UIMessage[] =>
  detail.messages.map((m) => ({ id: m.id, role: m.role, parts: m.parts as UIMessage["parts"] }));

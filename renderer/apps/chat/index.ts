import { lazy } from "react";
import type { AppDefinition } from "../types";

export const CHAT_APP_ID = "chat";

export const chat: AppDefinition = {
  id: CHAT_APP_ID,
  name: "Chat",
  icon: "chat",
  summary: "Ask an assistant about your projects, tasks, news and services.",
  feature: "ai-chat",
  component: lazy(() => import("./ChatApp")),
  commands: [
    { id: "chat.new", label: "New chat", group: "Chat", keys: ["n"] },
    { id: "chat.focus", label: "Write a message", group: "Chat", keys: ["/"] },
    { id: "chat.stop", label: "Stop the answer", group: "Chat" },
  ],
};

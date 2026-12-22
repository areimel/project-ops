// The chat module: what electron/ipc/aiChat.ts calls. The page holds the conversation during a session and sends
// all of it each turn; main checks it, streams the answer back as AI SDK UIMessage chunks and stores both. One turn
// runs per conversation: a newer one, or removing the conversation, stops the older and keeps it from writing.
import { convertToModelMessages, generateId, isStepCount, toUIMessageStream, validateUIMessages, type ToolSet, type UIMessage } from "ai";
import type { ConversationDetail, ConversationView } from "../../../../../shared/ai/chat";
import { localDayKey } from "../../../../../shared/projects/record";
import { brand } from "../../../../../shared/brand";
import { isFeatureOn } from "../../../../../shared/features";
import { emit } from "../../../../ipc/handle";
import {
  createConversation, findMessage, getConversation, listConversations, removeConversation, renameConversation, saveMessages,
} from "../../../../store/aiChat";
import { getSettings } from "../../../../store/settings";
import { openExternalHttps } from "../../../links";
import { log } from "../../../logger";
import { AI_ERROR_TEXT, AI_MAX_STEPS, aiErrorTag, aiErrorText, ownError, targetHost, type AiTarget } from "../../aiCore";
import { finishStream, registerStream, stopStream, streamWith } from "../../aiRun";
import { onAiChatOff, targetFor } from "../../profiles";
import { CHAT_MESSAGES, chatInstructions, checkTurn, linkAt, openableLink, storedAnswer, turnChannel, type TurnMessage } from "./chatCore";
import { chatTools } from "./chatTools";

const running = new Map<string, string>();   // conversation id -> the request id of its turn

/** Switching chat off ends its turns as a stop does, so what already arrived is kept. */
onAiChatOff(() => { for (const requestId of running.values()) stopStream(requestId); });

function requireChat(): void {
  if (!isFeatureOn("ai-chat", getSettings().features)) throw new Error(CHAT_MESSAGES.off);
}

/** A failure is logged: the change it reports has already happened. */
function pushConversations(): void {
  try { emit("ai:conversations-changed", listConversations()); } catch (e) {
    log.warn("ai", "Could not send the conversations to the page.", e instanceof Error ? e.message : String(e));
  }
}

export function conversations(): ConversationView[] {
  requireChat();
  return listConversations();
}

export function conversationCreate(): ConversationView {
  requireChat();
  const view = createConversation();
  pushConversations();
  return view;
}

export function conversationGet(id: string): ConversationDetail | null {
  requireChat();
  return getConversation(id);
}

export function conversationRename(id: string, title: string): void {
  requireChat();
  renameConversation(id, title);
  pushConversations();
}

export function conversationRemove(id: string): void {
  requireChat();
  const turn = running.get(id);
  running.delete(id);
  if (turn !== undefined) stopStream(turn);
  removeConversation(id);
  pushConversations();
}

/** Stopping is allowed whatever the flags say. */
export function chatStop(requestId: string): void {
  stopStream(requestId);
}

export function chatOpenLink(messageId: string, index: number): void {
  requireChat();
  const found = findMessage(messageId);
  if (!found || linkAt(found.message.parts, index) === null) throw new Error(CHAT_MESSAGES.link);
  const url = openableLink(found.message.parts, index);
  if (url === null || !openExternalHttps(url)) throw new Error(CHAT_MESSAGES.unsafe);
}

interface Turn {
  conversationId: string;
  requestId: string;
  profileId: string | null;
  messages: TurnMessage[];
  signal: AbortSignal;
}

/** False when nothing was written: the turn was replaced, or its conversation is gone. */
function save(turn: Turn, messages: TurnMessage[]): boolean {
  if (running.get(turn.conversationId) !== turn.requestId) return false;
  try {
    if (!saveMessages(turn.conversationId, messages, turn.profileId)) return false;
  } catch (e) {
    log.warn("ai", "Could not save the chat.", e instanceof Error ? e.message : String(e));
    return true;   // the answer still reaches the page
  }
  pushConversations();
  return true;
}

async function checked(raw: unknown, tools: ToolSet): Promise<TurnMessage[]> {
  const messages = checkTurn(raw);
  if (typeof messages === "string") throw new Error(messages);
  try {
    await validateUIMessages({ messages, tools: tools as Parameters<typeof validateUIMessages>[0]["tools"] });
  } catch {
    throw new Error(CHAT_MESSAGES.shape);
  }
  return messages;
}

/** Starts the answer and returns the loop that pushes it. */
async function start(turn: Turn, target: AiTarget, tools: ToolSet): Promise<() => Promise<void>> {
  const ui = turn.messages as unknown as UIMessage[];
  const modelMessages = await convertToModelMessages(ui, { tools, ignoreIncompleteToolCalls: true });
  let failure: string | null = null;
  const result = await streamWith(target, {
    system: chatInstructions({ today: localDayKey(Date.now()), appName: brand.name }),
    messages: modelMessages, tools, stopWhen: isStepCount(AI_MAX_STEPS),
    abortSignal: turn.signal, onError: (e) => { failure = e.message; },
  });
  const host = targetHost(target.profile);
  const stream = toUIMessageStream({
    stream: result.stream, tools, originalMessages: ui, generateMessageId: generateId,
    onError: (e) => {
      return aiErrorText(e, host, target.key);
    },
    onEnd: ({ responseMessage, isAborted }) => {
      const answer = storedAnswer(responseMessage, isAborted || turn.signal.aborted);
      if (answer) save(turn, [...turn.messages, answer]);
    },
  });
  return async () => {
    const channel = turnChannel(turn.requestId, (event) => emit("ai:chat-chunk", event));
    try {
      for await (const chunk of stream) channel.chunk(chunk);
    } catch (e) {
      log.warn("ai", "A chat stream broke off.", aiErrorTag(e));
      failure ??= ownError(e)?.message ?? AI_ERROR_TEXT.server;
    }
    channel.close(turn.signal.aborted, failure);
  };
}

function release(conversationId: string, requestId: string, signal: AbortSignal): void {
  if (running.get(conversationId) === requestId) running.delete(conversationId);
  if (!signal.aborted) finishStream(requestId);   // an abort already took it out of the registry
}

/**
 * Resolves once the turn is accepted; the answer arrives by push. A refusal rejects with no push. A stop that
 * arrives before the answer starts resolves and pushes `end`.
 */
export async function chatSend(
  conversationId: string, requestId: string, raw: unknown, profileId: string | null,
): Promise<void> {
  requireChat();
  if (!getConversation(conversationId)) throw new Error(CHAT_MESSAGES.gone);
  const signal = registerStream(requestId);
  const older = running.get(conversationId);
  if (older !== undefined) stopStream(older);
  running.set(conversationId, requestId);
  const stopped = (): void => {
    release(conversationId, requestId, signal);
    emit("ai:chat-chunk", { requestId, kind: "end" });
  };
  try {
    const tools = chatTools();
    const messages = await checked(raw, tools);
    const target = await targetFor({ profileId: profileId ?? undefined, role: "chat" });
    if (signal.aborted) { stopped(); return; }
    const turn: Turn = { conversationId, requestId, profileId, messages, signal };
    // The question is kept even if the app dies before the answer.
    if (!save(turn, messages) && running.get(conversationId) === requestId) throw new Error(CHAT_MESSAGES.gone);
    const pump = await start(turn, target, tools);
    void pump().finally(() => release(conversationId, requestId, signal));
  } catch (e) {
    if (signal.aborted) { stopped(); return; }
    release(conversationId, requestId, signal);
    throw e;   // an AiError stays one, so handle.ts does not log a provider's words
  }
}

// The chat channels of the AI integration. The messages are the one raw argument: main caps and validates them
// (features/ai/modules/chat). A link is opened by message id and number, never by address.
import { CHAT_LIMITS } from "../../shared/ai/chat";
import {
  chatOpenLink, chatSend, chatStop, conversationCreate, conversationGet, conversationRemove, conversationRename, conversations,
} from "../features/ai/modules/chat/chat";
import { CHAT_MESSAGE_ID } from "../features/ai/modules/chat/chatCore";
import { handle } from "./handle";
import { v } from "./validate";

export function register(): void {
  handle("ai:conversations", v.none, () => conversations());
  handle("ai:conversation-create", v.none, () => conversationCreate());
  handle("ai:conversation-get", v.args(v.recordId), (id) => conversationGet(id));
  handle("ai:conversation-rename", v.args(v.recordId, v.line({ max: CHAT_LIMITS.title })), (id, title) => conversationRename(id, title));
  handle("ai:conversation-remove", v.args(v.recordId), (id) => conversationRemove(id));
  handle("ai:chat-send", v.args(v.recordId, v.aiRequestId, v.raw, v.nullable(v.recordId)),
    (conversationId, requestId, messages, profileId) => chatSend(conversationId, requestId, messages, profileId));
  handle("ai:chat-stop", v.args(v.aiRequestId), (requestId) => chatStop(requestId));
  handle("ai:chat-open-link", v.args(v.string({ max: 64, pattern: CHAT_MESSAGE_ID }), v.int(0, 500)),
    (messageId, index) => chatOpenLink(messageId, index));
}

import type { ConversationDetail, ConversationView } from "../ai/chat";
import type { NewsAgentState, NewsAssessment, NewsReport, NewsResearchSource } from "../ai/newsAgent";
import type { AiProfilePatch, AiProfileView } from "../ai/profiles";
import type { AiChatEvent, AiStreamEvent, AiTestResult, AiTextRequest } from "../ai/request";
import { event, invoke } from "./define";

// The AI integration. Every model call runs in main; the page gets text and chunks. A base address travels
// page -> main only inside a healed AiProfilePatch and is checked again before every request. A key goes in once
// (`ai:profile-set-key`) and never comes back. Streams are named by a request id the page makes up.
export const aiIpc = {
  // profiles
  "ai:profiles": invoke<[], AiProfileView[]>(),
  "ai:profile-create": invoke<[patch: AiProfilePatch], AiProfileView>(),
  // provider in a patch is ignored. A key belongs to the address it was entered for: an update that changes the
  // base address's origin (scheme, host or port; to or from "" too) deletes the stored key in the same step, so a
  // changed address can never be sent the old key. The returned view then has `hasKey: false`.
  "ai:profile-update": invoke<[id: string, patch: AiProfilePatch], AiProfileView>(),
  "ai:profile-remove": invoke<[id: string], void>(),
  "ai:profile-set-key": invoke<[id: string, key: string | null], void>(),             // null removes it
  "ai:profile-test": invoke<[id: string], AiTestResult>(),                            // one short request
  "ai:profiles-changed": event<AiProfileView[]>(),
  // generic text (plugins use these through ctx.ai)
  "ai:generate": invoke<[request: AiTextRequest], { text: string }>(),
  "ai:stream-start": invoke<[requestId: string, request: AiTextRequest], void>(),      // resolves once the stream is accepted
  "ai:stream-stop": invoke<[requestId: string], void>(),                              // any text stream, research included
  "ai:stream-event": event<AiStreamEvent>(),
  // chat
  "ai:conversations": invoke<[], ConversationView[]>(),                               // newest first
  "ai:conversation-create": invoke<[], ConversationView>(),
  "ai:conversation-get": invoke<[id: string], ConversationDetail | null>(),
  "ai:conversation-rename": invoke<[id: string, title: string], void>(),
  "ai:conversation-remove": invoke<[id: string], void>(),
  "ai:chat-send": invoke<[conversationId: string, requestId: string, messages: unknown, profileId: string | null], void>(),   // messages: UIMessage[]
  "ai:chat-stop": invoke<[requestId: string], void>(),
  "ai:chat-open-link": invoke<[messageId: string, index: number], void>(),             // the n-th https link in a stored message
  "ai:chat-chunk": event<AiChatEvent>(),
  "ai:conversations-changed": event<ConversationView[]>(),
  // news agent
  "ai:news-assessments": invoke<[], NewsAssessment[]>(),                              // for the items `news:items` returns
  "ai:news-triage-run": invoke<[], void>(),                                           // score what is not scored yet
  "ai:news-report": invoke<[], NewsReport | null>(),                                  // the newest report
  "ai:news-report-run": invoke<[], void>(),                                           // write today's again
  "ai:news-research": invoke<[requestId: string, itemId: string], void>(),             // streams on ai:stream-event
  "ai:news-research-sources": invoke<[itemId: string], NewsResearchSource[]>(),       // the numbers a brief cites
  "ai:news-state": invoke<[], NewsAgentState>(),
  "ai:news-assessments-changed": event<NewsAssessment[]>(),
  "ai:news-report-changed": event<NewsReport | null>(),
  "ai:news-state-changed": event<NewsAgentState>(),
} as const;

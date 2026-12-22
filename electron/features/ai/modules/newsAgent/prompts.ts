// The news agent's prompts, in one place: the three system prompts, their builders and their character budgets.
export { TRIAGE_SYSTEM, triagePrompt, type AgentPrompt } from "./triagePrompt";
export { REPORT_SYSTEM, reportPrompt } from "./reportPrompt";
export { NO_ARTICLE_LINE, RESEARCH_SYSTEM, researchPrompt } from "./researchPrompt";
export { OWNER_CONTEXT_CHARS, REPORT_PROMPT_CHARS, RESEARCH_PROMPT_CHARS, TRIAGE_PROMPT_CHARS } from "./promptText";

// The one place that imports provider packages: a profile and its key to an AI SDK model.
// A provider package falls back to environment variables (OPENAI_API_KEY, ANTHROPIC_BASE_URL and the like) for
// whatever it is not given, so a hosted provider is always given an address and a key: the owner's, never the shell's.
import { createAnthropic } from "@ai-sdk/anthropic";
import { createGoogle } from "@ai-sdk/google";
import { createOpenAI } from "@ai-sdk/openai";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import type { LanguageModel } from "ai";
import { app } from "electron";
import { brand } from "../../../shared/brand";
import { PROVIDER_BASE_URLS, type AiTarget } from "./aiCore";
import { fakeModel } from "./aiFake";
import { aiFetch } from "./aiFetch";

export function modelFor(target: AiTarget): LanguageModel {
  if (!app.isPackaged && process.env[`${brand.envPrefix}_AI_FAKE`]) return fakeModel();
  const { provider, baseUrl, model } = target.profile;
  const fetch = aiFetch(baseUrl, provider);
  const apiKey = target.key ?? "";
  switch (provider) {
    case "openai-compatible":
      return createOpenAICompatible({ name: "profile", baseURL: baseUrl, apiKey: target.key ?? undefined, fetch })(model);
    case "anthropic":
      return createAnthropic({ baseURL: baseUrl || PROVIDER_BASE_URLS.anthropic, apiKey, fetch })(model);
    case "openai":
      return createOpenAI({ baseURL: baseUrl || PROVIDER_BASE_URLS.openai, apiKey, fetch })(model);
    case "google":
      return createGoogle({ baseURL: baseUrl || PROVIDER_BASE_URLS.google, apiKey, fetch })(model);
  }
}

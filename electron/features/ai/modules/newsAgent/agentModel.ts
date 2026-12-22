// The runner's side of the model and of what main holds: the profile for a job, the owner context, and the stand-in
// answers a fake run needs.
import { app } from "electron";
import type { AiRoleId } from "../../../../../shared/ai/roles";
import { brand } from "../../../../../shared/brand";
import { isFeatureOn } from "../../../../../shared/features";
import { newsSourcesStore } from "../../../../store/newsSources";
import { servicesStore } from "../../../../store/services";
import { getSettings } from "../../../../store/settings";
import { listViews } from "../../../projects";
import { targetHost, type AiTarget } from "../../aiCore";
import { fakeJson } from "../../aiFake";
import { targetFor } from "../../profiles";
import { buildOwnerContext, trackedNames } from "./ownerContext";
import { ownerContextInput } from "./ownerContextData";

export function gatherContext(): { context: string; tracked: string[] } {
  const settings = getSettings();
  const input = ownerContextInput({
    projects: listViews(),
    services: isFeatureOn("usage", settings.features) ? servicesStore().list() : [],
    sources: newsSourcesStore().list(),
    interests: settings.aiNewsInterests,
  });
  return { context: buildOwnerContext(input), tracked: trackedNames(input) };
}

export interface Job { target: AiTarget; host: string; model: string }

export async function jobFor(role: AiRoleId): Promise<Job> {
  const target = await targetFor({ role });
  const { name, model } = target.profile;
  return { target, host: targetHost(target.profile), model: `${name} (${model})` };
}

/** Only with the fake model: the prompt carries the answer it is to give (aiFake.ts). */
export function withFakeAnswer(prompt: string, answer: () => unknown): string {
  if (app.isPackaged || !process.env[`${brand.envPrefix}_AI_FAKE`]) return prompt;
  return `${prompt}\n${fakeJson(answer())}`;
}

/** An owner-readable line for a failure: the model wrappers' errors already are. */
export const errorText = (e: unknown): string => (e instanceof Error && e.message ? e.message : "The run failed.");

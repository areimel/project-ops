// ctx.ai: a plugin's calls to the owner's model, through the same channels the app uses. The key and the address
// stay in main. A stream is tied to the plugin's disposers, and every call does nothing once the plugin has stopped.
import type { PluginAi, PluginAiRequest, PluginAiStream } from "../../plugin-api/index";
import { resolveProfileId } from "../../shared/ai/roles";
import { isFeatureOn } from "../../shared/features";
import { errorMessage } from "../utils/errorMessage";
import { createStreamSlots, makeRequestId, pluginAiRequest, PLUGIN_STREAMS_BUSY, streamAction } from "./aiBridgeModel";
import type { Disposers } from "./runtimeModel";

/** A stream that never started. The rejection is marked handled, so a plugin that ignores `done` is not reported. */
function refused(done: Promise<string>): PluginAiStream {
  void done.catch(() => {});
  return Object.freeze({ done, stop: () => {} });
}

export function createPluginAi(pluginId: string, disposers: Disposers): PluginAi {
  const live = (): boolean => !disposers.closed;
  const slots = createStreamSlots();

  function stream(options: PluginAiRequest, onDelta: (text: string) => void): PluginAiStream {
    if (typeof onDelta !== "function") throw new Error("stream needs a function for the text.");
    const request = pluginAiRequest(options);
    if (!live()) return refused(Promise.resolve(""));
    const release = slots.take();
    if (!release) return refused(Promise.reject(new Error(PLUGIN_STREAMS_BUSY)));

    const requestId = makeRequestId();
    let text = "";
    let settled = false;
    let resolve!: (text: string) => void;
    let reject!: (error: Error) => void;
    const done = new Promise<string>((res, rej) => { resolve = res; reject = rej; });
    void done.catch(() => {});

    /** The one way out: unsubscribes, frees the slot and settles `done`. */
    const finish = (failure: string | null): void => {
      if (settled) return;
      settled = true;
      off();
      forget();
      release();
      if (failure === null) resolve(text);
      else reject(new Error(failure));
    };
    const stop = (): void => {
      if (settled) return;
      finish(null);
      void window.app.invoke("ai:stream-stop", requestId).catch(() => {});
    };

    // Subscribed before the start: the first text can arrive before the invoke resolves.
    const off = window.app.on("ai:stream-event", (event) => {
      if (settled) return;
      const action = streamAction(requestId, text, event);
      if (action.kind === "delta") {
        text = action.text;
        try { onDelta(action.delta); } catch (e) { console.error(`${pluginId}: ${errorMessage(e)}`); }
      } else if (action.kind === "done") finish(null);
      else if (action.kind === "fail") finish(action.message);
    });
    const forget = disposers.add(stop);
    window.app.invoke("ai:stream-start", requestId, request).catch((e: unknown) => finish(errorMessage(e)));
    return Object.freeze({ done, stop });
  }

  const ai: PluginAi = {
    async available() {
      if (!live()) return false;
      try {
        const [settings, profiles] = await Promise.all([window.app.invoke("settings:get"), window.app.invoke("ai:profiles")]);
        return live() && isFeatureOn("ai", settings.features)
          && resolveProfileId("plugins", settings.aiRoles, settings.aiDefaultProfile, profiles.map((p) => p.id)) !== null;
      } catch (e) {
        console.error(`${pluginId}: ${errorMessage(e)}`);
        return false;
      }
    },
    async profiles() {
      if (!live()) return [];
      const list = await window.app.invoke("ai:profiles");
      return live() ? list.map(({ id, name, model }) => ({ id, name, model })) : [];
    },
    async generate(options) {
      const request = pluginAiRequest(options);
      if (!live()) return "";
      const { text } = await window.app.invoke("ai:generate", request);
      return live() ? text : "";
    },
    stream,
  };
  return Object.freeze(ai);
}

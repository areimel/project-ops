import { describe, expect, it } from "vitest";
import { featureFlags, gateSources, withFeature } from "../renderer/utils/featureGate";

describe("featureFlags", () => {
  it("applies dependencies", () => {
    expect(featureFlags({ resources: false })).toEqual({ tasks: true, resources: false, news: false, usage: false });
  });
});

describe("withFeature", () => {
  it("stores a change and drops a key that equals the default", () => {
    expect(withFeature({}, "tasks", false)).toEqual({ tasks: false });
    expect(withFeature({ tasks: false }, "tasks", true)).toEqual({});
  });
  it("keeps an overridden dependent", () => {
    expect(withFeature({ news: true }, "resources", false)).toEqual({ news: true, resources: false });
  });
});

describe("gateSources", () => {
  const src = { tasks: [1], services: ["a"], news: [true] };
  it("keeps parts that are on by identity", () => {
    const out = gateSources(src, { tasks: true, resources: true, news: true, usage: true });
    expect(out.tasks).toBe(src.tasks);
    expect(out.services).toBe(src.services);
    expect(out.news).toBe(src.news);
  });
  it("empties each part whose feature is off", () => {
    expect(gateSources(src, { tasks: false, resources: true, news: false, usage: false })).toEqual({ tasks: [], services: [], news: [] });
  });
});

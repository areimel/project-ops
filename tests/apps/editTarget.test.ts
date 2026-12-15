import { describe, expect, it } from "vitest";
import { editTargetGone } from "../../renderer/utils/editTarget";

describe("editTargetGone", () => {
  it("is false while loading, even if the id is missing", () => {
    expect(editTargetGone("loading", "a", [])).toBe(false);
  });
  it("is false with nothing edited", () => {
    expect(editTargetGone("ready", null, [])).toBe(false);
  });
  it("is false while the record is present", () => {
    expect(editTargetGone("ready", "a", ["a", "b"])).toBe(false);
  });
  it("is true once a loaded list lacks the id", () => {
    expect(editTargetGone("ready", "a", ["b"])).toBe(true);
  });
  it("is false after an error", () => {
    expect(editTargetGone("error", "a", [])).toBe(false);
  });
});

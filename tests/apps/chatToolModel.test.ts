import { describe, expect, it } from "vitest";
import { shownToolState, toolName, toolText } from "../../renderer/apps/chat/elements/toolModel";

describe("toolName", () => {
  it("drops the tool- prefix only", () => {
    expect(toolName("tool-list_projects")).toBe("list_projects");
    expect(toolName("dynamic-tool")).toBe("dynamic-tool");
  });
});

describe("toolText", () => {
  it("keeps a string, indents the rest and survives undefined", () => {
    expect(toolText("a")).toBe("a");
    expect(toolText({ a: 1 })).toBe('{\n  "a": 1\n}');
    expect(toolText(undefined)).toBe("");
  });
});

describe("shownToolState", () => {
  it("shows an unfinished call of an ended answer as stopped", () => {
    expect(shownToolState("input-available", false)).toBe("stopped");
    expect(shownToolState("input-streaming", false)).toBe("stopped");
    expect(shownToolState("input-available", true)).toBe("input-available");
    expect(shownToolState("output-available", false)).toBe("output-available");
    expect(shownToolState("output-error", false)).toBe("output-error");
  });
});

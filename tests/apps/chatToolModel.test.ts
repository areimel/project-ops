import { describe, expect, it } from "vitest";
import { toolName, toolText } from "../../renderer/apps/chat/elements/toolModel";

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

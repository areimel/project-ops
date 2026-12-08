import { describe, expect, it } from "vitest";
import { ACTION_ACCELERATOR, ACTION_LABEL, DEV_ACTIONS, WINDOW_ACTIONS, actionAllowed, isDevAction } from "../shared/windowActions";

describe("windowActions", () => {
  it("labels every action in sentence case", () => {
    for (const a of WINDOW_ACTIONS) expect(ACTION_LABEL[a]).toMatch(/^[A-Z][a-z]+( [a-z]+)*$/);
  });
  it("knows the dev actions", () => {
    expect(DEV_ACTIONS.every(isDevAction)).toBe(true);
    expect(isDevAction("quit")).toBe(false);
  });
  it("refuses dev actions only when packaged", () => {
    expect(actionAllowed("reload", true)).toBe(false);
    expect(actionAllowed("reload", false)).toBe(true);
    expect(actionAllowed("close", true)).toBe(true);
  });
  it("only has accelerators for known actions", () => {
    for (const a of Object.keys(ACTION_ACCELERATOR)) expect(WINDOW_ACTIONS).toContain(a);
  });
});
